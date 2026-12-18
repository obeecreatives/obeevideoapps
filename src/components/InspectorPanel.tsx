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
  Info,
  Zap,
  Volume2,
  Play,
  Wand2,
} from 'lucide-react';
import {
  AspectRatio,
  BrollItem,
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
  aspectRatio?: AspectRatio;
  videoClips?: VideoClip[];
  brolls?: BrollItem[];
  selectedItem?: TimelineSelection | null;
  onSelectItem?: (item: TimelineSelection | null) => void;
  onUpdateClipTransition?: (
    target: { track: 'video' | 'broll'; id: string },
    patch: TransitionPatch
  ) => void;
  onApplyTransitionToAll?: (track: 'video' | 'broll', patch: TransitionPatch) => void;
  onPreviewTransitionAt?: (startSec: number) => void;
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
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  projectTitle = 'Proyek obeeMotion',
  duration = 15,
  aspectRatio = '16:9',
  videoClips = [],
  brolls = [],
  selectedItem = null,
  onSelectItem,
  onUpdateClipTransition,
  onApplyTransitionToAll,
  onPreviewTransitionAt,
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
}) => {
  const [activeTab, setActiveTab] = useState<'ai' | 'color' | 'transition' | 'layout' | 'detail'>('ai');
  const [syncCaptionsAndBroll, setSyncCaptionsAndBroll] = useState<boolean>(true);
  const [syncVideoFilter, setSyncVideoFilter] = useState<boolean>(false);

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

  const handleSelectFilterPreset = (type: FilterType) => {
    onUpdateFilter(FILTER_PRESETS[type]);
  };

  const tabs = [
    { id: 'ai' as const, label: 'AI', icon: Sparkles },
    { id: 'color' as const, label: 'Warna', icon: Palette },
    { id: 'transition' as const, label: 'Transisi', icon: Zap },
    { id: 'layout' as const, label: 'Layout', icon: Columns2 },
    { id: 'detail' as const, label: 'Detail', icon: Info },
  ];

  return (
    <div className="w-full h-full bg-[#16181d] flex flex-col overflow-hidden text-zinc-100">
      {/* CapCut Right Panel Header Tabs */}
      <div className="grid grid-cols-5 border-b border-zinc-800/80 bg-[#14161b] shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 px-0.5 flex flex-col items-center justify-center gap-1 text-[10px] font-medium border-b-2 transition-colors cursor-pointer ${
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

        {/* TAB 3: TRANSISI VISUAL & AUTO-SYNC SFX */}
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
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
