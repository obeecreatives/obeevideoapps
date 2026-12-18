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
} from 'lucide-react';
import {
  AspectRatio,
  VideoFilterSettings,
  FilterType,
  DirectorActionLog,
  LayoutSettings,
  PipPosition,
  PreviewQuality,
  ProjectThemePreset,
} from '../types/editor';
import { FILTER_PRESETS, LAYOUT_TEMPLATES } from '../constants/presets';
import { PROJECT_THEME_PACKS, getThemePackConfig } from '../constants/themePacks';
import { MultimodalCommandBar } from './MultimodalCommandBar';

interface InspectorPanelProps {
  projectTitle?: string;
  duration?: number;
  aspectRatio?: AspectRatio;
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
  const [activeTab, setActiveTab] = useState<'ai' | 'color' | 'layout' | 'detail'>('ai');
  const [syncCaptionsAndBroll, setSyncCaptionsAndBroll] = useState<boolean>(true);
  const [syncVideoFilter, setSyncVideoFilter] = useState<boolean>(false);

  const activeThemePack = getThemePackConfig(projectTheme);

  const handleSelectFilterPreset = (type: FilterType) => {
    onUpdateFilter(FILTER_PRESETS[type]);
  };

  const tabs = [
    { id: 'ai' as const, label: 'AI Edit', icon: Sparkles },
    { id: 'color' as const, label: 'Warna', icon: Palette },
    { id: 'layout' as const, label: 'Layout', icon: Columns2 },
    { id: 'detail' as const, label: 'Detail', icon: Info },
  ];

  return (
    <div className="w-full h-full bg-[#16181d] flex flex-col overflow-hidden text-zinc-100">
      {/* CapCut Right Panel Header Tabs */}
      <div className="grid grid-cols-4 border-b border-zinc-800/80 bg-[#14161b] shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-medium border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-cyan-400 text-cyan-400 bg-[#181b22]'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60'
              }`}
            >
              <Icon className="w-4 h-4" />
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

        {/* TAB 3: LAYOUT & SPLIT / PIP */}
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
