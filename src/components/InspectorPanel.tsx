import React, { useState } from 'react';
import {
  Sparkles,
  Palette,
  Columns2,
  Check,
  Rows2,
  PictureInPicture2,
  Maximize2,
  ArrowLeftRight,
  Move,
  Layers,
  History,
  RotateCcw,
  RotateCw,
  Info,
  Zap,
  Volume2,
  Play,
  Wand2,
  Focus,
  Plus,
  Trash2,
  Gauge,
} from 'lucide-react';
import {
  AspectRatio,
  BrollItem,
  CameraKeyframe,
  CameraMotionConfig,
  CameraMotionEasing,
  VideoClip,
  VideoFilterSettings,
  FilterType,
  DirectorActionLog,
  LayoutSettings,
  PipPosition,
  PreviewQuality,
  ProjectThemePreset,
  SfxType,
  TransitionType,
} from '../types/editor';
import { FILTER_PRESETS, LAYOUT_TEMPLATES } from '../constants/presets';
import { PROJECT_THEME_PACKS, getThemePackConfig } from '../constants/themePacks';
import {
  TRANSITION_OPTIONS,
  SFX_OPTIONS,
  getAutoSfxForTransition,
  getTransitionMeta,
} from '../constants/transitions';
import {
  CAMERA_MOTION_PRESETS,
  CAMERA_EASING_OPTIONS,
  CAMERA_FOCUS_PRESETS,
  DEFAULT_CAMERA_MOTION,
  buildStarterKeyframes,
  getCameraMotionMeta,
} from '../constants/cameraMotion';
import { sampleCameraNormalizedAt } from '../utils/cameraMotionRenderer';
import { playSfxLive } from '../utils/sfxSynthesizer';
import { TimelineSelection } from './Timeline';
import { MultimodalCommandBar } from './MultimodalCommandBar';

export interface TransitionPatch {
  transitionIn: TransitionType;
  transitionDuration: number;
  sfxType: SfxType;
  sfxAutoSync: boolean;
  sfxVolume: number;
}

interface InspectorPanelProps {
  projectTitle?: string;
  duration?: number;
  currentTime?: number;
  aspectRatio?: AspectRatio;
  videoClips?: VideoClip[];
  brolls?: BrollItem[];
  selectedItem?: TimelineSelection | null;
  onSelectItem?: (item: TimelineSelection | null) => void;
  onSeek?: (timeSec: number) => void;
  onUpdateClipTransition?: (
    target: { track: 'video' | 'broll'; id: string },
    patch: TransitionPatch
  ) => void;
  onApplyTransitionToAll?: (track: 'video' | 'broll', patch: TransitionPatch) => void;
  onPreviewTransitionAt?: (startSec: number) => void;
  onUpdateClipCameraMotion?: (clipId: string, config: CameraMotionConfig) => void;
  onApplyCameraMotionToAll?: (
    mode: 'same' | 'auto-rhythm' | 'reset',
    config?: CameraMotionConfig
  ) => void;
  onPreviewCameraClip?: (startSec: number) => void;
  videoClipsCount?: number;
  brollsCount?: number;
  captionsCount?: number;
  scriptsCount?: number;
  filterSettings: VideoFilterSettings;
  projectTheme?: ProjectThemePreset;
  onApplyThemePack?: (
    theme: ProjectThemePreset,
    options: { syncCaptionsAndBroll: boolean; syncVideoFilter: boolean }
  ) => void;
  actionLogs: DirectorActionLog[];
  layoutSettings: LayoutSettings;
  previewQuality: PreviewQuality;
  isProcessingCommand: boolean;
  statusMessage?: string;
  onExecuteCommand: (command: string, imageRef?: string) => Promise<void>;
  onUpdateLayoutSettings: (settings: LayoutSettings) => void;
  onPreviewQualityChange: (quality: PreviewQuality) => void;
  onUpdateFilter: (settings: VideoFilterSettings) => void;
  onSelectAspectRatio?: (ratio: AspectRatio) => void;
  onRotateVideo?: (
    target: string | 'all',
    deltaDeg: 90 | -90 | 180 | 0,
    autoSwapAspectRatio: boolean
  ) => void;
  onUpdateClipSpeed?: (
    target: string | 'all',
    patch: { speed?: number; preservesPitch?: boolean }
  ) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  projectTitle = 'Proyek obeeMotion',
  duration = 15,
  currentTime = 0,
  aspectRatio = '16:9',
  videoClips = [],
  brolls = [],
  selectedItem = null,
  onSelectItem,
  onSeek,
  onUpdateClipTransition,
  onApplyTransitionToAll,
  onPreviewTransitionAt,
  onUpdateClipCameraMotion,
  onApplyCameraMotionToAll,
  onPreviewCameraClip,
  videoClipsCount = 1,
  brollsCount = 0,
  captionsCount = 0,
  scriptsCount = 0,
  filterSettings,
  projectTheme = 'viral-retention',
  onApplyThemePack,
  actionLogs,
  layoutSettings,
  previewQuality,
  isProcessingCommand,
  statusMessage,
  onExecuteCommand,
  onUpdateLayoutSettings,
  onPreviewQualityChange,
  onUpdateFilter,
  onSelectAspectRatio,
  onRotateVideo,
  onUpdateClipSpeed,
}) => {
  const [activeTab, setActiveTab] = useState<
    'ai' | 'color' | 'camera' | 'transition' | 'layout' | 'detail'
  >('ai');
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [syncCaptionsAndBroll, setSyncCaptionsAndBroll] = useState<boolean>(true);
  const [syncVideoFilter, setSyncVideoFilter] = useState<boolean>(false);
  const [autoSwapAspectOnRotate, setAutoSwapAspectOnRotate] = useState<boolean>(true);

  const activeThemePack = getThemePackConfig(projectTheme);

  // Resolve target clip for the Transisi & Auto-Sync SFX tab
  const resolvedTransitionTarget: {
    track: 'video' | 'broll';
    id: string;
    label: string;
    startSec: number;
    transitionIn: TransitionType;
    transitionDuration: number;
    sfxType: SfxType;
    sfxAutoSync: boolean;
    sfxVolume: number;
  } | null = (() => {
    if (selectedItem?.track === 'broll') {
      const b = brolls.find((x) => x.id === selectedItem.id);
      if (b) {
        return {
          track: 'broll',
          id: b.id,
          label: `B-Roll: ${b.title}`,
          startSec: b.startSec,
          transitionIn: b.transitionIn || 'none',
          transitionDuration: b.transitionDuration ?? 0.36,
          sfxType: b.sfxType || 'none',
          sfxAutoSync: b.sfxAutoSync ?? true,
          sfxVolume: b.sfxVolume ?? 0.75,
        };
      }
    }
    if (selectedItem?.track === 'video') {
      const vIdx = videoClips.findIndex((x) => x.id === selectedItem.id);
      if (vIdx !== -1) {
        const v = videoClips[vIdx];
        return {
          track: 'video',
          id: v.id,
          label: `V1 #${vIdx + 1}: ${v.title}`,
          startSec: v.startSec,
          transitionIn: v.transitionIn || 'none',
          transitionDuration: v.transitionDuration ?? 0.38,
          sfxType: v.sfxType || 'none',
          sfxAutoSync: v.sfxAutoSync ?? true,
          sfxVolume: v.sfxVolume ?? 0.75,
        };
      }
    }
    // Default to 2nd V1 clip if multiple cuts exist (most common cut point), otherwise 1st V1 clip
    const fallbackIdx = videoClips.length > 1 ? 1 : 0;
    const v = videoClips[fallbackIdx];
    if (v) {
      return {
        track: 'video',
        id: v.id,
        label: `V1 #${fallbackIdx + 1}: ${v.title}`,
        startSec: v.startSec,
        transitionIn: v.transitionIn || 'none',
        transitionDuration: v.transitionDuration ?? 0.38,
        sfxType: v.sfxType || 'none',
        sfxAutoSync: v.sfxAutoSync ?? true,
        sfxVolume: v.sfxVolume ?? 0.75,
      };
    }
    return null;
  })();

  const commitTransitionChange = (nextPatch: TransitionPatch, playPreviewSound = false) => {
    if (!resolvedTransitionTarget || !onUpdateClipTransition) return;
    onUpdateClipTransition(
      { track: resolvedTransitionTarget.track, id: resolvedTransitionTarget.id },
      nextPatch
    );
    if (playPreviewSound && nextPatch.sfxType !== 'none') {
      playSfxLive(nextPatch.sfxType, nextPatch.sfxVolume);
    }
  };

  // Resolve target V1 segment for the Kamera & Keyframe tab
  const resolvedCameraClip: VideoClip | null = (() => {
    if (selectedItem?.track === 'video') {
      const found = videoClips.find((c) => c.id === selectedItem.id);
      if (found) return found;
    }
    const atPlayhead = videoClips.find(
      (c) => currentTime >= c.startSec && currentTime < c.startSec + c.duration
    );
    return atPlayhead || videoClips[0] || null;
  })();

  const activeCameraConfig: CameraMotionConfig = {
    ...DEFAULT_CAMERA_MOTION,
    ...(resolvedCameraClip?.cameraMotion || {}),
  };

  const sortedKeyframes: CameraKeyframe[] = [
    ...(activeCameraConfig.keyframes || []),
  ].sort((a, b) => a.timeOffset - b.timeOffset);

  const activeKeyframe: CameraKeyframe | null =
    sortedKeyframes.find((k) => k.id === selectedKeyframeId) || sortedKeyframes[0] || null;

  const commitCameraChange = (nextConfig: CameraMotionConfig) => {
    if (!resolvedCameraClip || !onUpdateClipCameraMotion) return;
    onUpdateClipCameraMotion(resolvedCameraClip.id, nextConfig);
  };

  const handleAddKeyframeAtPlayhead = () => {
    if (!resolvedCameraClip || !onUpdateClipCameraMotion) return;
    const rawLocal = currentTime - resolvedCameraClip.startSec;
    const clampedLocal = Number(
      Math.max(0, Math.min(resolvedCameraClip.duration, rawLocal >= 0 && rawLocal <= resolvedCameraClip.duration ? rawLocal : resolvedCameraClip.duration * 0.5)).toFixed(2)
    );
    const sampled = sampleCameraNormalizedAt(
      activeCameraConfig,
      clampedLocal,
      resolvedCameraClip.duration
    );
    const existing = [...sortedKeyframes];
    const nearbyIdx = existing.findIndex((k) => Math.abs(k.timeOffset - clampedLocal) < 0.08);
    if (nearbyIdx !== -1) {
      const updatedKf: CameraKeyframe = {
        ...existing[nearbyIdx],
        timeOffset: clampedLocal,
        scale: Math.max(1, sampled.scale),
        panX: sampled.panX,
        panY: sampled.panY,
      };
      existing[nearbyIdx] = updatedKf;
      setSelectedKeyframeId(updatedKf.id);
      commitCameraChange({
        ...activeCameraConfig,
        type: 'custom-keyframes',
        keyframes: existing.sort((a, b) => a.timeOffset - b.timeOffset),
      });
      return;
    }

    const newKf: CameraKeyframe = {
      id: `kf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeOffset: clampedLocal,
      scale: Math.max(1, Number(sampled.scale.toFixed(2))),
      panX: Number(sampled.panX.toFixed(2)),
      panY: Number(sampled.panY.toFixed(2)),
      easing: activeCameraConfig.easing || 'ease-in-out',
    };
    const nextList = [...existing, newKf].sort((a, b) => a.timeOffset - b.timeOffset);
    setSelectedKeyframeId(newKf.id);
    commitCameraChange({
      ...activeCameraConfig,
      type: 'custom-keyframes',
      keyframes: nextList,
    });
    if (onSeek) {
      onSeek(Number((resolvedCameraClip.startSec + clampedLocal).toFixed(2)));
    }
  };

  const handleUpdateActiveKeyframe = (patch: Partial<CameraKeyframe>) => {
    if (!resolvedCameraClip || !activeKeyframe) return;
    const nextList = sortedKeyframes
      .map((k) => {
        if (k.id !== activeKeyframe.id) return k;
        const nextOffset =
          patch.timeOffset !== undefined
            ? Number(
                Math.max(0, Math.min(resolvedCameraClip.duration, patch.timeOffset)).toFixed(2)
              )
            : k.timeOffset;
        return { ...k, ...patch, timeOffset: nextOffset };
      })
      .sort((a, b) => a.timeOffset - b.timeOffset);

    commitCameraChange({
      ...activeCameraConfig,
      type: 'custom-keyframes',
      keyframes: nextList,
    });
  };

  const handleDeleteActiveKeyframe = () => {
    if (!activeKeyframe || sortedKeyframes.length <= 1) return;
    const remaining = sortedKeyframes.filter((k) => k.id !== activeKeyframe.id);
    setSelectedKeyframeId(remaining[0]?.id || null);
    commitCameraChange({
      ...activeCameraConfig,
      type: 'custom-keyframes',
      keyframes: remaining,
    });
  };

  const handleSelectFilterPreset = (type: FilterType) => {
    onUpdateFilter(FILTER_PRESETS[type]);
  };

  const tabs = [
    { id: 'ai' as const, label: 'AI', icon: Sparkles },
    { id: 'color' as const, label: 'Warna', icon: Palette },
    { id: 'camera' as const, label: 'Kamera', icon: Focus },
    { id: 'transition' as const, label: 'Transisi', icon: Zap },
    { id: 'layout' as const, label: 'Layout', icon: Columns2 },
    { id: 'detail' as const, label: 'Detail', icon: Info },
  ];

  return (
    <div className="w-full h-full bg-[#16181d] flex flex-col overflow-hidden text-zinc-100">
      {/* CapCut Right Panel Header Tabs */}
      <div className="grid grid-cols-6 border-b border-zinc-800/80 bg-[#14161b] shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 px-0.5 flex flex-col items-center justify-center gap-1 text-[9.5px] font-medium border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-cyan-400 text-cyan-400 bg-[#181b22]'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* TAB 1: AI EDIT & DIRECTOR LOG */}
        {activeTab === 'ai' && (
          <div className="space-y-4">
            <MultimodalCommandBar
              onExecuteCommand={onExecuteCommand}
              isProcessing={isProcessingCommand}
              statusMessage={statusMessage}
              compact
            />

            {/* Director History */}
            <div className="pt-3 border-t border-zinc-800/80 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Riwayat Aksi ({actionLogs.length})
                </span>
              </div>

              {actionLogs.length === 0 ? (
                <div className="text-center py-5 text-zinc-500 text-xs border border-dashed border-zinc-800 rounded-md">
                  Belum ada tindakan AI.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {actionLogs.slice(0, 6).map((log) => (
                    <div
                      key={log.id}
                      className="p-2 rounded-md bg-[#1a1d24] border border-zinc-800/80 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-400">
                        <span className="font-medium text-cyan-400 truncate">
                          {log.command}
                        </span>
                        <span className="font-mono tabular-nums text-zinc-500 shrink-0">
                          {log.timestamp}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-300 leading-snug">
                        {log.actionSummary}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: THEME PACK & COLOR GRADING */}
        {activeTab === 'color' && (
          <div className="space-y-4">
            {/* 1-Click Global Theme Pack */}
            {onApplyThemePack && (
              <div className="space-y-2 pb-3 border-b border-zinc-800/80">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Theme Pack (1-Klik)</span>
                  </span>
                  <span className="text-[10px] font-medium text-cyan-300 truncate">
                    {activeThemePack.name}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PROJECT_THEME_PACKS.map((pack) => {
                    const isSelected = projectTheme === pack.id;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() =>
                          onApplyThemePack(pack.id, {
                            syncCaptionsAndBroll,
                            syncVideoFilter,
                          })
                        }
                        title={pack.desc}
                        className={`p-2 rounded-lg border text-left transition-all cursor-pointer space-y-1 ${
                          isSelected
                            ? 'bg-cyan-500/15 border-cyan-400 text-cyan-100'
                            : 'bg-[#1a1d24] border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1">
                            {pack.previewSwatches.map((hex, idx) => (
                              <span
                                key={idx}
                                className="w-2.5 h-2.5 rounded-full border border-white/20 shrink-0"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          {isSelected && <Check className="w-3 h-3 text-cyan-400 shrink-0" />}
                        </div>
                        <div className="text-[11px] font-bold leading-tight truncate">
                          {pack.name}
                        </div>
                        <div className="text-[9px] text-zinc-400 leading-tight truncate">
                          {pack.tagline}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-1 pt-0.5">
                  <label className="flex items-center gap-1.5 text-[10px] text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={syncCaptionsAndBroll}
                      onChange={(e) => setSyncCaptionsAndBroll(e.target.checked)}
                      className="accent-cyan-400 rounded cursor-pointer"
                    />
                    <span>Selaraskan gaya semua Subtitle & aksen B-Roll</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-[10px] text-zinc-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={syncVideoFilter}
                      onChange={(e) => setSyncVideoFilter(e.target.checked)}
                      className="accent-cyan-400 rounded cursor-pointer"
                    />
                    <span>Sekaligus terapkan preset Filter Warna video</span>
                  </label>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200">Preset LUT</span>
                <button
                  type="button"
                  onClick={() => handleSelectFilterPreset('none')}
                  className="text-[11px] text-zinc-400 hover:text-cyan-400 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'cinematic-teal', name: 'Teal & Orange', color: 'from-cyan-500 to-amber-500' },
                    { id: 'cyberpunk', name: 'Cyberpunk', color: 'from-purple-500 to-pink-500' },
                    { id: 'vintage', name: 'Vintage 1980', color: 'from-amber-600 to-yellow-500' },
                    { id: 'noir', name: 'Film Noir', color: 'from-zinc-900 to-zinc-400' },
                    { id: 'hdr', name: 'Clean HDR', color: 'from-blue-500 to-emerald-500' },
                    { id: 'none', name: 'Normal', color: 'from-zinc-700 to-zinc-600' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectFilterPreset(p.id)}
                    className={`p-2 rounded-md border flex items-center justify-between text-xs transition-colors cursor-pointer ${
                      filterSettings.filter === p.id
                        ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200 font-semibold'
                        : 'bg-[#1a1d24] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className={`w-3 h-3 rounded-full bg-gradient-to-r shrink-0 ${p.color}`} />
                      <span className="truncate">{p.name}</span>
                    </div>
                    {filterSettings.filter === p.id && <Check className="w-3 h-3 text-cyan-400 shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3 pt-3 border-t border-zinc-800/80 text-xs">
              <div>
                <div className="flex justify-between text-zinc-400 mb-1">
                  <span>Contrast</span>
                  <span className="font-mono tabular-nums text-cyan-400">
                    {Math.round(filterSettings.contrast * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.05"
                  value={filterSettings.contrast}
                  onChange={(e) =>
                    onUpdateFilter({ ...filterSettings, contrast: parseFloat(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-zinc-400 mb-1">
                  <span>Saturation</span>
                  <span className="font-mono tabular-nums text-cyan-400">
                    {Math.round(filterSettings.saturation * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="2.5"
                  step="0.05"
                  value={filterSettings.saturation}
                  onChange={(e) =>
                    onUpdateFilter({ ...filterSettings, saturation: parseFloat(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-zinc-400 mb-1">
                  <span>Brightness</span>
                  <span className="font-mono tabular-nums text-cyan-400">
                    {Math.round(filterSettings.brightness * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.02"
                  value={filterSettings.brightness}
                  onChange={(e) =>
                    onUpdateFilter({ ...filterSettings, brightness: parseFloat(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-zinc-400 mb-1">
                  <span>Vignette</span>
                  <span className="font-mono tabular-nums text-cyan-400">
                    {Math.round(filterSettings.vignette * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="0.9"
                  step="0.05"
                  value={filterSettings.vignette}
                  onChange={(e) =>
                    onUpdateFilter({ ...filterSettings, vignette: parseFloat(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: KEYFRAME & AUTO CAMERA MOTION PER SEGMEN */}
        {activeTab === 'camera' && (
          <div className="space-y-3.5 text-xs">
            {/* Target V1 Segment Selector + Live Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-zinc-100 flex items-center gap-1.5">
                  <Focus className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Gerak Kamera V1</span>
                </span>
                {resolvedCameraClip && (onPreviewCameraClip || onPreviewTransitionAt) && (
                  <button
                    type="button"
                    onClick={() =>
                      (onPreviewCameraClip || onPreviewTransitionAt)?.(resolvedCameraClip.startSec)
                    }
                    className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                    title="Putar segmen ini dari awal untuk melihat gerak kamera"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                    <span>Pratinjau</span>
                  </button>
                )}
              </div>

              <select
                value={resolvedCameraClip?.id || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) return;
                  onSelectItem?.({ track: 'video', id });
                  const chosen = videoClips.find((c) => c.id === id);
                  if (chosen && onSeek) {
                    onSeek(Number(chosen.startSec.toFixed(2)));
                  }
                }}
                className="w-full bg-[#1a1d24] border border-zinc-700/90 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-100 outline-none focus:border-cyan-400 cursor-pointer"
              >
                {videoClips.map((clip, i) => {
                  const cm = clip.cameraMotion;
                  const badge =
                    cm && cm.type !== 'none'
                      ? cm.type === 'custom-keyframes'
                        ? ` [KF ${(cm.keyframes || []).length}]`
                        : ` [${getCameraMotionMeta(cm.type).shortLabel}]`
                      : '';
                  return (
                    <option key={clip.id} value={clip.id} className="bg-zinc-900">
                      V1 #{i + 1} · {clip.title} ({clip.startSec.toFixed(1)}s–
                      {(clip.startSec + clip.duration).toFixed(1)}s){badge}
                    </option>
                  );
                })}
              </select>
            </div>

            {resolvedCameraClip && (
              <>
                {/* 8 Camera Motion Presets Grid */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="font-semibold text-zinc-200">Preset Gerak Kamera</span>
                    <span className="font-mono text-[10px] text-cyan-300">
                      {getCameraMotionMeta(activeCameraConfig.type).label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CAMERA_MOTION_PRESETS.map((preset) => {
                      const isSelected = activeCameraConfig.type === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.desc}
                          onClick={() => {
                            if (preset.id === 'custom-keyframes') {
                              const existingKfs =
                                activeCameraConfig.keyframes &&
                                activeCameraConfig.keyframes.length > 0
                                  ? activeCameraConfig.keyframes
                                  : buildStarterKeyframes(resolvedCameraClip.duration, 'zoom-in');
                              setSelectedKeyframeId(existingKfs[0]?.id || null);
                              commitCameraChange({
                                ...activeCameraConfig,
                                type: 'custom-keyframes',
                                keyframes: existingKfs,
                              });
                            } else {
                              commitCameraChange({
                                ...activeCameraConfig,
                                type: preset.id,
                                intensity:
                                  activeCameraConfig.type === 'none'
                                    ? preset.defaultIntensity
                                    : activeCameraConfig.intensity,
                                easing: preset.defaultEasing,
                              });
                            }
                          }}
                          className={`p-2 rounded-lg border text-left transition-all cursor-pointer space-y-0.5 ${
                            isSelected
                              ? 'bg-cyan-500/15 border-cyan-400 text-cyan-100'
                              : 'bg-[#1a1d24] border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: preset.accentHex }}
                              />
                              <span className="text-[11px] font-bold truncate">{preset.label}</span>
                            </div>
                            {isSelected && <Check className="w-3 h-3 text-cyan-400 shrink-0" />}
                          </div>
                          <div className="text-[9px] text-zinc-400 truncate">{preset.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* AUTO CAMERA MOTION CONTROLS (when using non-manual preset) */}
                {activeCameraConfig.type !== 'none' &&
                  activeCameraConfig.type !== 'custom-keyframes' && (
                    <div className="p-2.5 rounded-xl bg-[#1a1d24] border border-zinc-800 space-y-3">
                      {/* Intensity Slider */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-zinc-400">
                          <span>Intensitas Gerak</span>
                          <span className="font-mono tabular-nums text-cyan-400">
                            {Math.round(activeCameraConfig.intensity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={activeCameraConfig.intensity}
                          onChange={(e) =>
                            commitCameraChange({
                              ...activeCameraConfig,
                              intensity: parseFloat(e.target.value),
                            })
                          }
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      </div>

                      {/* Easing Curve */}
                      <div className="space-y-1">
                        <div className="text-[10px] text-zinc-400 font-medium">Kurva Easing</div>
                        <div className="grid grid-cols-4 gap-1">
                          {CAMERA_EASING_OPTIONS.map((ease) => {
                            const active = (activeCameraConfig.easing || 'ease-in-out') === ease.id;
                            return (
                              <button
                                key={ease.id}
                                type="button"
                                title={ease.desc}
                                onClick={() =>
                                  commitCameraChange({
                                    ...activeCameraConfig,
                                    easing: ease.id,
                                  })
                                }
                                className={`py-1 px-1 rounded-md border text-[10px] font-semibold transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                    : 'bg-zinc-900/90 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                                }`}
                              >
                                {ease.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Focus Target Framing */}
                      <div className="space-y-1">
                        <div className="text-[10px] text-zinc-400 font-medium">
                          Titik Fokus Framing
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {CAMERA_FOCUS_PRESETS.map((fp) => {
                            const active =
                              Math.abs((activeCameraConfig.focusX ?? 0.5) - fp.focusX) < 0.05 &&
                              Math.abs((activeCameraConfig.focusY ?? 0.4) - fp.focusY) < 0.08;
                            return (
                              <button
                                key={fp.id}
                                type="button"
                                onClick={() =>
                                  commitCameraChange({
                                    ...activeCameraConfig,
                                    focusX: fp.focusX,
                                    focusY: fp.focusY,
                                  })
                                }
                                className={`py-1 px-2 rounded-md border text-[10px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                                    : 'bg-zinc-900/90 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                                }`}
                              >
                                {fp.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Convert preset to manual keyframes */}
                      <button
                        type="button"
                        onClick={() => {
                          const dur = resolvedCameraClip.duration;
                          const s0 = sampleCameraNormalizedAt(activeCameraConfig, 0, dur);
                          const sMid = sampleCameraNormalizedAt(activeCameraConfig, dur * 0.5, dur);
                          const sEnd = sampleCameraNormalizedAt(activeCameraConfig, dur, dur);
                          const uid = (tag: string) => `kf-${Date.now()}-${tag}`;
                          const converted: CameraKeyframe[] = [
                            {
                              id: uid('0'),
                              timeOffset: 0,
                              scale: Math.max(1, s0.scale),
                              panX: s0.panX,
                              panY: s0.panY,
                              easing: activeCameraConfig.easing || 'ease-in-out',
                            },
                            {
                              id: uid('1'),
                              timeOffset: Number((dur * 0.5).toFixed(2)),
                              scale: Math.max(1, sMid.scale),
                              panX: sMid.panX,
                              panY: sMid.panY,
                              easing: activeCameraConfig.easing || 'ease-in-out',
                            },
                            {
                              id: uid('2'),
                              timeOffset: Number(dur.toFixed(2)),
                              scale: Math.max(1, sEnd.scale),
                              panX: sEnd.panX,
                              panY: sEnd.panY,
                              easing: activeCameraConfig.easing || 'ease-in-out',
                            },
                          ];
                          setSelectedKeyframeId(converted[1].id);
                          commitCameraChange({
                            ...activeCameraConfig,
                            type: 'custom-keyframes',
                            keyframes: converted,
                          });
                        }}
                        className="w-full py-1.5 px-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-300 hover:text-rose-300 text-[10px] font-semibold transition-colors cursor-pointer"
                      >
                        Ubah Gerakan Ini ke Keyframe Manual (◆)
                      </button>
                    </div>
                  )}

                {/* CUSTOM KEYFRAMES EDITOR */}
                {activeCameraConfig.type === 'custom-keyframes' && (
                  <div className="p-2.5 rounded-xl bg-[#1a1d24] border border-rose-500/35 space-y-3">
                    {/* Quick Starter Templates */}
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-semibold text-rose-300">
                        Keyframe Manual ({sortedKeyframes.length})
                      </span>
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { id: 'zoom-in', label: 'Zoom+' },
                            { id: 'zoom-out', label: 'Zoom-' },
                            { id: 'punch-hold', label: 'Punch' },
                            { id: 'pan-sweep', label: 'Pan' },
                          ] as const
                        ).map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              const nextKfs = buildStarterKeyframes(
                                resolvedCameraClip.duration,
                                tpl.id
                              );
                              setSelectedKeyframeId(nextKfs[0]?.id || null);
                              commitCameraChange({
                                ...activeCameraConfig,
                                type: 'custom-keyframes',
                                keyframes: nextKfs,
                              });
                            }}
                            className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[9px] text-zinc-300 hover:text-cyan-300 cursor-pointer"
                            title={`Isi pola keyframe ${tpl.label}`}
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Interactive Mini-Timeline with Diamond Keyframe Markers */}
                    <div className="space-y-1.5">
                      <div
                        onClick={(e) => {
                          if (!onSeek) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const ratio = Math.max(
                            0,
                            Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))
                          );
                          onSeek(
                            Number(
                              (resolvedCameraClip.startSec + ratio * resolvedCameraClip.duration).toFixed(
                                2
                              )
                            )
                          );
                        }}
                        className="relative h-8 rounded-md bg-[#0f1116] border border-zinc-800 cursor-pointer overflow-visible"
                        title="Klik untuk menggeser playhead di dalam segmen ini"
                      >
                        {/* Baseline bar */}
                        <div className="absolute left-2 right-2 top-1/2 -translate-y-1/2 h-0.5 bg-zinc-700/80 rounded-full pointer-events-none" />

                        {/* Live Playhead inside this clip */}
                        {currentTime >= resolvedCameraClip.startSec &&
                          currentTime <= resolvedCameraClip.startSec + resolvedCameraClip.duration && (
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 pointer-events-none z-10"
                              style={{
                                left: `${
                                  ((currentTime - resolvedCameraClip.startSec) /
                                    Math.max(0.1, resolvedCameraClip.duration)) *
                                  100
                                }%`,
                              }}
                            />
                          )}

                        {/* Keyframe Diamonds */}
                        {sortedKeyframes.map((kf, idx) => {
                          const pct =
                            (kf.timeOffset / Math.max(0.1, resolvedCameraClip.duration)) * 100;
                          const isCurrent = activeKeyframe?.id === kf.id;
                          return (
                            <button
                              key={kf.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedKeyframeId(kf.id);
                                if (onSeek) {
                                  onSeek(
                                    Number((resolvedCameraClip.startSec + kf.timeOffset).toFixed(2))
                                  );
                                }
                              }}
                              style={{ left: `${Math.max(3, Math.min(97, pct))}%` }}
                              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rotate-45 border transition-transform cursor-pointer z-20 ${
                                isCurrent
                                  ? 'bg-rose-400 border-white scale-125 shadow-[0_0_8px_rgba(251,113,133,0.85)]'
                                  : 'bg-amber-300/90 border-zinc-900 hover:scale-110'
                              }`}
                              title={`Keyframe #${idx + 1} · ${kf.timeOffset.toFixed(2)}s · Zoom ${Math.round(
                                kf.scale * 100
                              )}%`}
                            />
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono tabular-nums text-[9.5px] text-zinc-500">
                          0.0s — {resolvedCameraClip.duration.toFixed(1)}s
                        </span>
                        <button
                          type="button"
                          onClick={handleAddKeyframeAtPlayhead}
                          className="px-2 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah ◆ di Playhead</span>
                        </button>
                      </div>
                    </div>

                    {/* Selected Keyframe Parameter Sliders */}
                    {activeKeyframe && (
                      <div className="pt-2 border-t border-zinc-800 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-zinc-100">
                            Edit Keyframe #{sortedKeyframes.findIndex((k) => k.id === activeKeyframe.id) + 1}
                          </span>
                          <button
                            type="button"
                            disabled={sortedKeyframes.length <= 1}
                            onClick={handleDeleteActiveKeyframe}
                            className="p-1 rounded bg-zinc-900 hover:bg-rose-500/20 disabled:opacity-30 text-zinc-400 hover:text-rose-300 cursor-pointer disabled:cursor-not-allowed"
                            title="Hapus keyframe terpilih"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Time Offset */}
                        <div className="space-y-0.5">
                          <div className="flex justify-between text-[10px] text-zinc-400">
                            <span>Waktu dalam Klip</span>
                            <span className="font-mono tabular-nums text-cyan-300">
                              {activeKeyframe.timeOffset.toFixed(2)} dtk
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={Number(resolvedCameraClip.duration.toFixed(2))}
                            step={0.05}
                            value={activeKeyframe.timeOffset}
                            onChange={(e) => {
                              const nextT = parseFloat(e.target.value);
                              handleUpdateActiveKeyframe({ timeOffset: nextT });
                              if (onSeek) {
                                onSeek(Number((resolvedCameraClip.startSec + nextT).toFixed(2)));
                              }
                            }}
                            className="w-full accent-cyan-400 cursor-pointer"
                          />
                        </div>

                        {/* Zoom Scale */}
                        <div className="space-y-0.5">
                          <div className="flex justify-between text-[10px] text-zinc-400">
                            <span>Zoom (Scale)</span>
                            <span className="font-mono tabular-nums text-amber-300">
                              {Math.round(activeKeyframe.scale * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={2}
                            step={0.02}
                            value={activeKeyframe.scale}
                            onChange={(e) =>
                              handleUpdateActiveKeyframe({ scale: parseFloat(e.target.value) })
                            }
                            className="w-full accent-amber-400 cursor-pointer"
                          />
                        </div>

                        {/* Pan X & Pan Y */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-0.5">
                            <div className="flex justify-between text-[10px] text-zinc-400">
                              <span>Pan X</span>
                              <span className="font-mono tabular-nums text-zinc-200">
                                {Math.round(activeKeyframe.panX * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-0.3}
                              max={0.3}
                              step={0.01}
                              value={activeKeyframe.panX}
                              onChange={(e) =>
                                handleUpdateActiveKeyframe({ panX: parseFloat(e.target.value) })
                              }
                              className="w-full accent-rose-400 cursor-pointer"
                            />
                          </div>
                          <div className="space-y-0.5">
                            <div className="flex justify-between text-[10px] text-zinc-400">
                              <span>Pan Y</span>
                              <span className="font-mono tabular-nums text-zinc-200">
                                {Math.round(activeKeyframe.panY * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-0.3}
                              max={0.3}
                              step={0.01}
                              value={activeKeyframe.panY}
                              onChange={(e) =>
                                handleUpdateActiveKeyframe({ panY: parseFloat(e.target.value) })
                              }
                              className="w-full accent-rose-400 cursor-pointer"
                            />
                          </div>
                        </div>

                        {/* Easing for this keyframe */}
                        <div className="grid grid-cols-4 gap-1">
                          {CAMERA_EASING_OPTIONS.map((ease) => {
                            const active = (activeKeyframe.easing || 'ease-in-out') === ease.id;
                            return (
                              <button
                                key={ease.id}
                                type="button"
                                onClick={() =>
                                  handleUpdateActiveKeyframe({
                                    easing: ease.id as CameraMotionEasing,
                                  })
                                }
                                className={`py-1 px-1 rounded border text-[9.5px] font-semibold cursor-pointer ${
                                  active
                                    ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                                }`}
                              >
                                {ease.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 1-Click Global Auto Camera Actions */}
                {onApplyCameraMotionToAll && (
                  <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
                    <div className="text-[10px] text-zinc-400 font-medium">
                      Otomatisasi Kamera Seluruh Segmen V1
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplyCameraMotionToAll('auto-rhythm')}
                      className="w-full py-2 px-2.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-between"
                      title="Otomatis memberi ritme gerak kamera bergantian (Zoom In, Punch-In, Zoom Out, Pan) ke semua segmen V1"
                    >
                      <span className="flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Auto Kamera Dinamis (1-Klik)</span>
                      </span>
                      <span className="font-mono text-[10px] text-cyan-300">
                        {videoClips.length} klip
                      </span>
                    </button>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onApplyCameraMotionToAll('same', activeCameraConfig)}
                        className="py-1.5 px-2 rounded-lg bg-[#1a1d24] hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[10px] font-semibold transition-colors cursor-pointer truncate"
                      >
                        Samakan Semua V1
                      </button>
                      <button
                        type="button"
                        onClick={() => onApplyCameraMotionToAll('reset')}
                        className="py-1.5 px-2 rounded-lg bg-[#1a1d24] hover:bg-rose-500/15 border border-zinc-700 hover:border-rose-500/50 text-zinc-300 hover:text-rose-300 text-[10px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Statis</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 4: TRANSISI VISUAL & AUTO-SYNC SFX */}
        {activeTab === 'transition' && (
          <div className="space-y-3.5 text-xs">
            {/* Target Clip Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-zinc-100 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Target Klip Masuk</span>
                </span>
                {resolvedTransitionTarget && onPreviewTransitionAt && (
                  <button
                    type="button"
                    onClick={() => onPreviewTransitionAt(resolvedTransitionTarget.startSec)}
                    className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                    title="Lompat & putar tepat di titik transisi ini"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                    <span>Pratinjau</span>
                  </button>
                )}
              </div>

              <select
                value={
                  resolvedTransitionTarget
                    ? `${resolvedTransitionTarget.track}:${resolvedTransitionTarget.id}`
                    : ''
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val || !onSelectItem) return;
                  const [track, id] = val.split(':') as ['video' | 'broll', string];
                  onSelectItem({ track, id });
                }}
                className="w-full bg-[#1a1d24] border border-zinc-700/90 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-100 outline-none focus:border-cyan-400 cursor-pointer"
              >
                {videoClips.length > 0 && (
                  <optgroup label="Segmen Video V1" className="bg-zinc-900">
                    {videoClips.map((clip, i) => (
                      <option key={clip.id} value={`video:${clip.id}`} className="bg-zinc-900">
                        V1 #{i + 1} · {clip.title} ({clip.startSec.toFixed(1)}s)
                        {clip.transitionIn && clip.transitionIn !== 'none'
                          ? ` [${getTransitionMeta(clip.transitionIn).shortLabel}]`
                          : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
                {brolls.length > 0 && (
                  <optgroup label="Klip B-Roll" className="bg-zinc-900">
                    {brolls.map((br) => (
                      <option key={br.id} value={`broll:${br.id}`} className="bg-zinc-900">
                        B-Roll · {br.title} ({br.startSec.toFixed(1)}s)
                        {br.transitionIn && br.transitionIn !== 'none'
                          ? ` [${getTransitionMeta(br.transitionIn).shortLabel}]`
                          : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            {resolvedTransitionTarget && (
              <>
                {/* 6 Visual Transition Cards */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="font-semibold text-zinc-200">Efek Transisi Masuk</span>
                    <span className="font-mono text-[10px] text-cyan-300">
                      {getTransitionMeta(resolvedTransitionTarget.transitionIn).label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TRANSITION_OPTIONS.map((opt) => {
                      const isSelected = resolvedTransitionTarget.transitionIn === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            const nextSfx = resolvedTransitionTarget.sfxAutoSync
                              ? getAutoSfxForTransition(opt.id)
                              : resolvedTransitionTarget.sfxType;
                            commitTransitionChange(
                              {
                                transitionIn: opt.id,
                                transitionDuration: opt.defaultDuration,
                                sfxType: nextSfx,
                                sfxAutoSync: resolvedTransitionTarget.sfxAutoSync,
                                sfxVolume: resolvedTransitionTarget.sfxVolume,
                              },
                              true
                            );
                          }}
                          title={opt.desc}
                          className={`p-2 rounded-lg border text-left transition-all cursor-pointer space-y-0.5 ${
                            isSelected
                              ? 'bg-cyan-500/15 border-cyan-400 text-cyan-100'
                              : 'bg-[#1a1d24] border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: opt.accentHex }}
                              />
                              <span className="text-[11px] font-bold truncate">{opt.label}</span>
                            </div>
                            {isSelected && <Check className="w-3 h-3 text-cyan-400 shrink-0" />}
                          </div>
                          <div className="text-[9px] text-zinc-400 truncate">
                            {opt.defaultSfx === 'none'
                              ? 'Tanpa SFX'
                              : `Auto SFX: ${opt.defaultSfx}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Transition Duration Slider */}
                {resolvedTransitionTarget.transitionIn !== 'none' && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Durasi Transisi</span>
                      <span className="font-mono tabular-nums text-cyan-400">
                        {resolvedTransitionTarget.transitionDuration.toFixed(2)} dtk
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={0.8}
                      step={0.02}
                      value={resolvedTransitionTarget.transitionDuration}
                      onChange={(e) =>
                        commitTransitionChange({
                          transitionIn: resolvedTransitionTarget.transitionIn,
                          transitionDuration: parseFloat(e.target.value),
                          sfxType: resolvedTransitionTarget.sfxType,
                          sfxAutoSync: resolvedTransitionTarget.sfxAutoSync,
                          sfxVolume: resolvedTransitionTarget.sfxVolume,
                        })
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </div>
                )}

                {/* Auto-Sync SFX Box */}
                <div className="p-2.5 rounded-xl bg-[#1a1d24] border border-zinc-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-100 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={resolvedTransitionTarget.sfxAutoSync}
                        onChange={(e) => {
                          const nextAuto = e.target.checked;
                          const nextSfx = nextAuto
                            ? getAutoSfxForTransition(resolvedTransitionTarget.transitionIn)
                            : resolvedTransitionTarget.sfxType;
                          commitTransitionChange(
                            {
                              transitionIn: resolvedTransitionTarget.transitionIn,
                              transitionDuration: resolvedTransitionTarget.transitionDuration,
                              sfxType: nextSfx,
                              sfxAutoSync: nextAuto,
                              sfxVolume: resolvedTransitionTarget.sfxVolume,
                            },
                            nextAuto
                          );
                        }}
                        className="accent-cyan-400 rounded cursor-pointer"
                      />
                      <Wand2 className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>Auto-Sync SFX</span>
                    </label>
                    <button
                      type="button"
                      disabled={resolvedTransitionTarget.sfxType === 'none'}
                      onClick={() =>
                        playSfxLive(
                          resolvedTransitionTarget.sfxType,
                          resolvedTransitionTarget.sfxVolume
                        )
                      }
                      className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-35 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Tes Suara</span>
                    </button>
                  </div>

                  {/* SFX Type Grid */}
                  <div className="grid grid-cols-5 gap-1">
                    {SFX_OPTIONS.map((sfx) => {
                      const active = resolvedTransitionTarget.sfxType === sfx.id;
                      return (
                        <button
                          key={sfx.id}
                          type="button"
                          title={sfx.desc}
                          onClick={() =>
                            commitTransitionChange(
                              {
                                transitionIn: resolvedTransitionTarget.transitionIn,
                                transitionDuration: resolvedTransitionTarget.transitionDuration,
                                sfxType: sfx.id,
                                sfxAutoSync: false,
                                sfxVolume: resolvedTransitionTarget.sfxVolume,
                              },
                              sfx.id !== 'none'
                            )
                          }
                          className={`py-1.5 px-1 rounded-md border text-[10px] font-semibold transition-colors cursor-pointer truncate ${
                            active
                              ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                              : 'bg-zinc-900/90 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {sfx.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  {/* SFX Volume */}
                  {resolvedTransitionTarget.sfxType !== 'none' && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-zinc-400">
                        <span>Volume SFX</span>
                        <span className="font-mono tabular-nums text-amber-300">
                          {Math.round(resolvedTransitionTarget.sfxVolume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={1}
                        step={0.05}
                        value={resolvedTransitionTarget.sfxVolume}
                        onChange={(e) =>
                          commitTransitionChange({
                            transitionIn: resolvedTransitionTarget.transitionIn,
                            transitionDuration: resolvedTransitionTarget.transitionDuration,
                            sfxType: resolvedTransitionTarget.sfxType,
                            sfxAutoSync: resolvedTransitionTarget.sfxAutoSync,
                            sfxVolume: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                    </div>
                  )}
                </div>

                {/* 1-Click Apply Globally */}
                {onApplyTransitionToAll && (
                  <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
                    <div className="text-[10px] text-zinc-400 font-medium">
                      Terapkan Cepat Sekaligus
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onApplyTransitionToAll('video', {
                            transitionIn: resolvedTransitionTarget.transitionIn,
                            transitionDuration: resolvedTransitionTarget.transitionDuration,
                            sfxType: resolvedTransitionTarget.sfxType,
                            sfxAutoSync: resolvedTransitionTarget.sfxAutoSync,
                            sfxVolume: resolvedTransitionTarget.sfxVolume,
                          })
                        }
                        className="w-full py-1.5 px-2.5 rounded-lg bg-[#1a1d24] hover:bg-cyan-500/15 border border-zinc-700 hover:border-cyan-400/60 text-zinc-200 hover:text-cyan-200 text-[11px] font-semibold transition-colors cursor-pointer text-left flex items-center justify-between"
                      >
                        <span>Terapkan ke Semua Potongan V1</span>
                        <span className="font-mono text-[10px] text-zinc-400">
                          {videoClips.length} klip
                        </span>
                      </button>
                      {brolls.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onApplyTransitionToAll('broll', {
                              transitionIn: resolvedTransitionTarget.transitionIn,
                              transitionDuration: resolvedTransitionTarget.transitionDuration,
                              sfxType: resolvedTransitionTarget.sfxType,
                              sfxAutoSync: resolvedTransitionTarget.sfxAutoSync,
                              sfxVolume: resolvedTransitionTarget.sfxVolume,
                            })
                          }
                          className="w-full py-1.5 px-2.5 rounded-lg bg-[#1a1d24] hover:bg-amber-400/15 border border-zinc-700 hover:border-amber-400/60 text-zinc-200 hover:text-amber-200 text-[11px] font-semibold transition-colors cursor-pointer text-left flex items-center justify-between"
                        >
                          <span>Terapkan ke Semua B-Roll</span>
                          <span className="font-mono text-[10px] text-zinc-400">
                            {brolls.length} klip
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 4: LAYOUT & SPLIT / PIP */}
        {activeTab === 'layout' && (
          <div className="space-y-4">
            {/* Template Picker */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-200">Template Video</div>
              <div className="grid grid-cols-2 gap-1.5">
                {LAYOUT_TEMPLATES.map((tmpl) => {
                  const isSelected = layoutSettings.type === tmpl.type;
                  return (
                    <button
                      key={tmpl.type}
                      type="button"
                      onClick={() => onUpdateLayoutSettings({ ...layoutSettings, type: tmpl.type })}
                      className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200'
                          : 'bg-[#1a1d24] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="font-semibold text-[11px] text-zinc-100 flex items-center gap-1 truncate">
                          {tmpl.type === 'solo' && <Maximize2 className="w-3 h-3 text-cyan-400 shrink-0" />}
                          {tmpl.type === 'split-vertical' && <Rows2 className="w-3 h-3 text-amber-400 shrink-0" />}
                          {tmpl.type === 'split-horizontal' && <Columns2 className="w-3 h-3 text-emerald-400 shrink-0" />}
                          {tmpl.type === 'pip' && <PictureInPicture2 className="w-3 h-3 text-purple-400 shrink-0" />}
                          {tmpl.type === 'reaction-frame' && <Layers className="w-3 h-3 text-rose-400 shrink-0" />}
                          <span className="truncate">{tmpl.name}</span>
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-400 line-clamp-1">{tmpl.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {layoutSettings.type !== 'solo' && (
              <div className="space-y-3 pt-3 border-t border-zinc-800/80">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLayoutSettings({ ...layoutSettings, swapSlots: !layoutSettings.swapSlots })
                  }
                  className="w-full py-2 px-3 rounded-md bg-cyan-400 hover:bg-cyan-300 text-black font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Tukar Posisi Slot 1 ⇄ Slot 2</span>
                </button>

                {layoutSettings.type.startsWith('split') && (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-zinc-400">
                      <span>Rasio Split</span>
                      <span className="font-mono tabular-nums text-cyan-400">
                        {Math.round(layoutSettings.splitRatio * 100)}:{100 - Math.round(layoutSettings.splitRatio * 100)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.25"
                      max="0.75"
                      step="0.05"
                      value={layoutSettings.splitRatio}
                      onChange={(e) =>
                        onUpdateLayoutSettings({ ...layoutSettings, splitRatio: parseFloat(e.target.value) })
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </div>
                )}

                {layoutSettings.type === 'pip' && (
                  <div className="space-y-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex justify-between text-zinc-400">
                        <span>Skala PIP</span>
                        <span className="font-mono tabular-nums text-cyan-400">
                          {Math.round(layoutSettings.pipScale * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.20"
                        max="0.65"
                        step="0.05"
                        value={layoutSettings.pipScale}
                        onChange={(e) =>
                          onUpdateLayoutSettings({ ...layoutSettings, pipScale: parseFloat(e.target.value) })
                        }
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                        <Move className="w-3 h-3 text-cyan-400" />
                        Posisi Sudut PIP
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {([
                          { id: 'top-left' as PipPosition, label: 'Kiri Atas' },
                          { id: 'center' as PipPosition, label: 'Tengah' },
                          { id: 'top-right' as PipPosition, label: 'Kanan Atas' },
                          { id: 'bottom-left' as PipPosition, label: 'Kiri Bawah' },
                          { id: 'bottom-right' as PipPosition, label: 'Kanan Bawah' },
                        ]).map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => onUpdateLayoutSettings({ ...layoutSettings, pipPosition: pos.id })}
                            className={`py-1 px-1.5 rounded text-[10px] border cursor-pointer ${
                              layoutSettings.pipPosition === pos.id
                                ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200'
                                : 'bg-[#1a1d24] border-zinc-800 text-zinc-400'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Kecepatan Video (CapCut Style: 0.25x - 4x + Keep Pitch) */}
            {onUpdateClipSpeed && resolvedCameraClip && (() => {
              const currentClipSpeed = Number(
                Math.max(0.25, Math.min(4, Number(resolvedCameraClip.speed) || 1)).toFixed(2)
              );
              const keepPitch = resolvedCameraClip.preservesPitch !== false;
              const clipIndex = videoClips.findIndex((c) => c.id === resolvedCameraClip.id);
              const speedTag =
                currentClipSpeed < 0.99
                  ? 'Slow-Mo'
                  : currentClipSpeed > 1.01
                  ? 'Cepat'
                  : 'Normal';
              const presets = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4];
              return (
                <div className="pt-3 border-t border-zinc-800/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-amber-400" />
                      <span>Kecepatan Video</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-mono text-[11px] px-1.5 py-0.5 rounded border font-semibold tabular-nums ${
                          Math.abs(currentClipSpeed - 1) > 0.01
                            ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                            : 'bg-zinc-800/80 border-zinc-700 text-zinc-300'
                        }`}
                      >
                        {currentClipSpeed.toFixed(2).replace(/\.00$/, '')}x
                      </span>
                      {Math.abs(currentClipSpeed - 1) > 0.01 && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClipSpeed(resolvedCameraClip.id, { speed: 1 })
                          }
                          className="text-[10px] px-1.5 py-0.5 rounded bg-[#1a1d24] hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer transition-colors"
                          title="Kembalikan kecepatan ke 1x"
                        >
                          Reset 1x
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-zinc-400 bg-[#1a1d24] border border-zinc-800/90 rounded-md px-2 py-1">
                    <span className="truncate">
                      Klip aktif:{' '}
                      <strong className="text-zinc-200 font-mono">
                        V1 #{clipIndex >= 0 ? clipIndex + 1 : 1}
                      </strong>{' '}
                      · {speedTag}
                    </span>
                    <span className="font-mono tabular-nums text-cyan-300 shrink-0 ml-2">
                      Durasi {resolvedCameraClip.duration.toFixed(1)}s
                    </span>
                  </div>

                  {/* Quick Speed Presets (CapCut Style) */}
                  <div className="grid grid-cols-4 gap-1">
                    {presets.map((val) => {
                      const isActive = Math.abs(currentClipSpeed - val) < 0.015;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            onUpdateClipSpeed(resolvedCameraClip.id, { speed: val })
                          }
                          className={`py-1.5 px-1 rounded-md border font-mono text-[11px] tabular-nums cursor-pointer transition-colors ${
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

                  {/* Continuous Speed Slider */}
                  <div className="space-y-1">
                    <input
                      type="range"
                      min={0.25}
                      max={4}
                      step={0.05}
                      value={currentClipSpeed}
                      onChange={(e) =>
                        onUpdateClipSpeed(resolvedCameraClip.id, {
                          speed: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-amber-400 h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
                      aria-label="Slider kecepatan video"
                    />
                    <div className="flex items-center justify-between text-[9px] font-mono text-zinc-500">
                      <span>0.25x Slow</span>
                      <span>1x Normal</span>
                      <span>2x</span>
                      <span>4x Cepat</span>
                    </div>
                  </div>

                  {/* Keep Pitch Toggle */}
                  <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={keepPitch}
                      onChange={(e) =>
                        onUpdateClipSpeed(resolvedCameraClip.id, {
                          preservesPitch: e.target.checked,
                        })
                      }
                      className="accent-amber-400 rounded cursor-pointer"
                    />
                    <span>Pertahankan nada suara (Keep Pitch)</span>
                  </label>

                  {videoClips.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClipSpeed('all', {
                          speed: currentClipSpeed,
                          preservesPitch: keepPitch,
                        })
                      }
                      className="w-full py-1.5 px-2.5 rounded-lg bg-[#1a1d24] hover:bg-amber-500/15 border border-zinc-700 hover:border-amber-400/60 text-zinc-200 hover:text-amber-200 text-[11px] font-semibold transition-colors cursor-pointer flex items-center justify-between"
                    >
                      <span>
                        Terapkan {currentClipSpeed.toFixed(2).replace(/\.00$/, '')}x ke Semua Klip V1
                      </span>
                      <span className="font-mono text-[10px] text-zinc-400">
                        {videoClips.length} klip
                      </span>
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Rotasi Video (16:9 ⇄ 9:16 & Sudut 0°/90°/180°/270°) */}
            {onRotateVideo && (
              <div className="pt-3 border-t border-zinc-800/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                    <RotateCw className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Rotasi Video</span>
                  </div>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 font-semibold tabular-nums">
                    {resolvedCameraClip?.rotation || 0}°
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onRotateVideo(
                        resolvedCameraClip?.id || 'all',
                        -90,
                        autoSwapAspectOnRotate
                      )
                    }
                    className="py-1.5 px-1.5 rounded-md border bg-[#1a1d24] hover:bg-zinc-800 border-zinc-800 hover:border-cyan-400/60 text-zinc-200 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    title="Putar 90° berlawanan jarum jam"
                  >
                    <RotateCcw className="w-3 h-3 text-cyan-400" />
                    <span>-90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRotateVideo(
                        resolvedCameraClip?.id || 'all',
                        90,
                        autoSwapAspectOnRotate
                      )
                    }
                    className="py-1.5 px-1.5 rounded-md border bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/40 text-cyan-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    title="Putar 90° searah jarum jam (16:9 ⇄ 9:16)"
                  >
                    <RotateCw className="w-3 h-3 text-cyan-300" />
                    <span>+90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRotateVideo(resolvedCameraClip?.id || 'all', 180, false)
                    }
                    className="py-1.5 px-1.5 rounded-md border bg-[#1a1d24] hover:bg-zinc-800 border-zinc-800 hover:border-zinc-600 text-zinc-300 text-[11px] font-medium cursor-pointer transition-colors"
                    title="Putar terbalik 180°"
                  >
                    180°
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRotateVideo(resolvedCameraClip?.id || 'all', 0, false)
                    }
                    className="py-1.5 px-1.5 rounded-md border bg-[#1a1d24] hover:bg-zinc-800 border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-zinc-200 text-[11px] font-medium cursor-pointer transition-colors"
                    title="Kembalikan ke 0°"
                  >
                    0°
                  </button>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoSwapAspectOnRotate}
                    onChange={(e) => setAutoSwapAspectOnRotate(e.target.checked)}
                    className="accent-cyan-400 rounded cursor-pointer"
                  />
                  <span>Otomatis tukar rasio 16:9 ⇄ 9:16 saat diputar 90°</span>
                </label>

                {videoClips.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRotateVideo('all', 90, autoSwapAspectOnRotate)}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-[#1a1d24] hover:bg-cyan-500/15 border border-zinc-700 hover:border-cyan-400/60 text-zinc-200 hover:text-cyan-200 text-[11px] font-semibold transition-colors cursor-pointer flex items-center justify-between"
                  >
                    <span>Putar +90° Semua Segmen V1</span>
                    <span className="font-mono text-[10px] text-zinc-400">
                      {videoClips.length} klip
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Preview Quality */}
            <div className="pt-3 border-t border-zinc-800/80 space-y-2">
              <div className="text-xs font-semibold text-zinc-200">Kualitas Preview</div>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'draft', label: 'Draft' },
                  { id: 'normal', label: '720p' },
                  { id: 'high', label: '1080p' },
                ] as const).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onPreviewQualityChange(q.id)}
                    className={`py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                      previewQuality === q.id
                        ? 'bg-cyan-500/15 border-cyan-400 text-cyan-300'
                        : 'bg-[#1a1d24] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: DETAIL PROYEK (CapCut Style) */}
        {activeTab === 'detail' && (
          <div className="space-y-4 text-xs">
            <div className="text-cyan-400 font-semibold text-xs pb-1 border-b border-zinc-800/80">
              Detail Proyek
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-[100px_1fr] gap-2 items-start">
                <span className="text-zinc-400">Nama</span>
                <span className="text-zinc-100 font-medium break-words">{projectTitle}</span>
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-2 items-center">
                <span className="text-zinc-400">Durasi</span>
                <span className="text-zinc-100 font-mono tabular-nums">{duration.toFixed(1)} detik</span>
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-2 items-center">
                <span className="text-zinc-400">Rasio aspek</span>
                {onSelectAspectRatio ? (
                  <div className="flex flex-wrap gap-1">
                    {(['16:9', '9:16', '1:1', '4:5'] as AspectRatio[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => onSelectAspectRatio(r)}
                        className={`px-2 py-0.5 rounded border font-mono text-[11px] cursor-pointer transition-colors ${
                          aspectRatio === r
                            ? 'bg-cyan-500/15 border-cyan-400 text-cyan-300 font-semibold'
                            : 'bg-[#1a1d24] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-zinc-100 font-mono">{aspectRatio}</span>
                )}
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-2 items-center">
                <span className="text-zinc-400">Theme Pack</span>
                <span className="text-cyan-300 font-medium">{activeThemePack.name}</span>
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-2 items-center">
                <span className="text-zinc-400">Ruang warna</span>
                <span className="text-zinc-100">Rec. 709 SDR</span>
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-2 items-center">
                <span className="text-zinc-400">Resolusi</span>
                <span className="text-zinc-100">
                  {previewQuality === 'draft'
                    ? 'Draft (Ringan)'
                    : previewQuality === 'normal'
                    ? 'HD 720p'
                    : 'Full HD 1080p'}
                </span>
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-2 items-center">
                <span className="text-zinc-400">Track aktif</span>
                <span className="text-zinc-200">
                  {videoClipsCount} Video · {brollsCount} B-Roll · {captionsCount} Teks · {scriptsCount} Script
                </span>
              </div>
              {onUpdateClipSpeed && resolvedCameraClip && (
                <div className="pt-3 border-t border-zinc-800/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-300 font-semibold flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-amber-400" />
                      Kecepatan Klip Aktif
                    </span>
                    <span className="font-mono text-[11px] text-amber-300 font-semibold tabular-nums">
                      {(Number(resolvedCameraClip.speed) || 1).toFixed(2).replace(/\.00$/, '')}x
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[0.5, 1, 1.5, 2].map((val) => {
                      const active = Math.abs((Number(resolvedCameraClip.speed) || 1) - val) < 0.015;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => onUpdateClipSpeed(resolvedCameraClip.id, { speed: val })}
                          className={`py-1 rounded border font-mono text-[11px] cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                              : 'bg-[#1a1d24] hover:bg-zinc-800 border-zinc-800 text-zinc-300'
                          }`}
                        >
                          {val}x
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('layout')}
                    className="w-full py-1 px-2 rounded bg-[#1a1d24] hover:bg-zinc-800 border border-zinc-800 text-[11px] text-cyan-300 cursor-pointer transition-colors"
                  >
                    Buka Kontrol Speed Lengkap (0.25x – 4x) →
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
