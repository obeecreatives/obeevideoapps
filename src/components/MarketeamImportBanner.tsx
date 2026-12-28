import React, { useState } from 'react';
import {
  Sparkles,
  Layers,
  FilePlus2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  X,
  Calendar,
  Megaphone,
  Link2,
  FileJson,
  Shield,
  Mic,
} from 'lucide-react';
import { MarketeamPayload } from '../lib/marketeamBridge';
import { NarratorVoiceId } from '../types/editor';
import {
  NARRATOR_PERSONAS,
  NARRATOR_PROVIDER_META,
  NARRATOR_PROVIDER_ORDER,
} from '../constants/narratorVoices';

interface MarketeamImportBannerProps {
  items: MarketeamPayload[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onUseInExplainer: (item: MarketeamPayload) => void;
  onUseInBrollStudio: (item: MarketeamPayload) => void;
  onCreateNewProjectWithScript: (item: MarketeamPayload) => Promise<void> | void;
  autoGenerateVo: boolean;
  onToggleAutoGenerateVo: (enabled: boolean) => void;
  narratorVoiceId: NarratorVoiceId;
  onChangeNarratorVoiceId: (voiceId: NarratorVoiceId) => void;
  onEnableSafeZone?: () => void;
  onDismiss: () => void;
}

export const MarketeamImportBanner: React.FC<MarketeamImportBannerProps> = ({
  items,
  activeIndex,
  onSelectIndex,
  onUseInExplainer,
  onUseInBrollStudio,
  onCreateNewProjectWithScript,
  autoGenerateVo,
  onToggleAutoGenerateVo,
  narratorVoiceId,
  onChangeNarratorVoiceId,
  onEnableSafeZone,
  onDismiss,
}) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [isCreatingProject, setIsCreatingProject] = useState(false);

  if (!items || items.length === 0) return null;

  const safeIndex = activeIndex >= 0 && activeIndex < items.length ? activeIndex : 0;
  const activeItem = items[safeIndex];

  const handleCopyScript = async () => {
    const content = [
      activeItem.title ? `Judul: ${activeItem.title}` : '',
      activeItem.script || '',
      activeItem.cta ? `CTA: ${activeItem.cta}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleCreateProjectClick = async () => {
    if (isCreatingProject) return;
    setIsCreatingProject(true);
    try {
      await onCreateNewProjectWithScript(activeItem);
    } finally {
      setIsCreatingProject(false);
    }
  };

  if (isMinimized) {
    return (
      <div className="w-full bg-[#111722] border-b border-cyan-500/35 px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-zinc-100 shrink-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-[10px] font-bold text-cyan-300 shrink-0">
            <Sparkles className="w-3 h-3" />
            <span>MARKETEAM</span>
          </span>
          {activeItem.brandColor && (
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
              style={{ backgroundColor: activeItem.brandColor }}
              title={`Warna Brand: ${activeItem.brandColor}`}
            />
          )}
          <span className="font-semibold text-zinc-200 truncate">
            {activeItem.brand} — {activeItem.title}
          </span>
          {items.length > 1 && (
            <span className="text-[10px] font-mono text-zinc-400 shrink-0">
              ({safeIndex + 1}/{items.length} item)
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] font-medium text-cyan-300 flex items-center gap-1 cursor-pointer transition-colors"
            title="Perluas paket naskah MARKETEAM"
          >
            <ChevronDown className="w-3.5 h-3.5" />
            <span>Buka Paket</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-zinc-800/80 cursor-pointer transition-colors"
            title="Tutup banner MARKETEAM"
            aria-label="Tutup banner MARKETEAM"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-gradient-to-r from-[#101622] via-[#131a27] to-[#10151f] border-b border-cyan-500/40 px-2.5 py-2 sm:px-3 sm:py-2.5 text-zinc-100 shrink-0 z-30 shadow-lg max-h-[42vh] lg:max-h-none overflow-y-auto">
      <div className="max-w-[1600px] mx-auto space-y-2">
        {/* Top Row: Banner Title + Metadata + Pinned Top-Right Minimize/Close */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-x-2 gap-y-1 min-w-0 flex-1 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/45 text-[11px] font-bold text-cyan-200 shrink-0 whitespace-nowrap">
              {activeItem.sourceMode === 'json' ? (
                <FileJson className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              )}
              <span className="sm:hidden">MARKETEAM Dimuat</span>
              <span className="hidden sm:inline">Paket Naskah MARKETEAM Dimuat</span>
            </span>

            <span className="text-[11px] font-semibold text-white truncate max-w-[150px] sm:max-w-none">
              {activeItem.brand}
            </span>

            {(activeItem.channel || activeItem.contentType) && (
              <span className="text-[10px] font-medium text-indigo-300/90 truncate">
                · {[activeItem.channel, activeItem.contentType].filter(Boolean).join(' · ')}
              </span>
            )}

            {activeItem.brandColor && (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-400 shrink-0"
                title={`Warna aksen brand: ${activeItem.brandColor}`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-sm border border-white/30"
                  style={{ backgroundColor: activeItem.brandColor }}
                />
                <span className="hidden sm:inline">{activeItem.brandColor}</span>
              </span>
            )}

            {(activeItem.scheduledFor || activeItem.scheduledTime) && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-zinc-400">
                <Calendar className="w-3 h-3 text-zinc-500" />
                <span>
                  {[activeItem.scheduledFor, activeItem.scheduledTime].filter(Boolean).join(' ')}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {onEnableSafeZone && (
              <button
                type="button"
                onClick={onEnableSafeZone}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700/80 text-[10px] font-medium text-zinc-300 hover:text-cyan-300 cursor-pointer transition-colors"
                title="Aktifkan panduan Safe-Zone 9:16 Reels/TikTok di kanvas pratinjau"
              >
                <Shield className="w-3 h-3 text-cyan-400" />
                <span>Safe-Zone 9:16</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              className="p-1 rounded-md bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-100 cursor-pointer transition-colors"
              title="Kecilkan banner"
              aria-label="Kecilkan banner MARKETEAM"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md bg-zinc-900/80 hover:bg-rose-950/70 border border-zinc-800 hover:border-rose-500/40 text-zinc-400 hover:text-rose-300 cursor-pointer transition-colors"
              title="Tutup paket MARKETEAM"
              aria-label="Tutup paket MARKETEAM"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Multi-item Queue Picker (only shown when imported JSON contains > 1 content item) */}
        {items.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <span className="text-[10px] font-semibold text-zinc-400 whitespace-nowrap shrink-0">
              Antrean ({items.length}):
            </span>
            <div className="flex items-center gap-1.5">
              {items.map((item, idx) => {
                const isSelected = idx === safeIndex;
                return (
                  <button
                    key={item.id || `${item.brand}-${item.title}-${idx}`}
                    type="button"
                    onClick={() => onSelectIndex(idx)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer border flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-100'
                        : 'bg-[#0e1118] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-75">#{idx + 1}</span>
                    <span className="max-w-[180px] truncate">{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Middle Row: Title + Tagline + CTA + Script Preview + Copy */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-1.5 sm:gap-2 items-stretch">
          <div className="lg:col-span-5 bg-[#0c0f15] border border-zinc-800/90 rounded-lg p-2 flex flex-col justify-between gap-1 min-w-0">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white leading-snug truncate" title={activeItem.title}>
                {activeItem.title}
              </div>
              {activeItem.tagline && (
                <div className="text-[10px] text-zinc-400 truncate mt-0.5" title={activeItem.tagline}>
                  {activeItem.tagline}
                </div>
              )}
            </div>
            {activeItem.cta && (
              <div className="flex items-center gap-1.5 text-[10px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded px-2 py-1">
                <Megaphone className="w-3 h-3 shrink-0 text-emerald-400" />
                <span className="truncate font-medium">CTA: {activeItem.cta}</span>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-[#0c0f15] border border-zinc-800/90 rounded-lg p-2 flex items-start justify-between gap-2 min-w-0">
            <div className="flex-1 min-w-0 max-h-12 sm:max-h-16 overflow-y-auto pr-1 text-[11px] text-zinc-300 leading-relaxed whitespace-pre-wrap">
              {activeItem.script || (
                <span className="text-zinc-500 italic">
                  (Tidak ada teks naskah — hanya judul &amp; metadata brand)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleCopyScript}
              className="px-2 py-1 rounded-md bg-zinc-800/90 hover:bg-zinc-700 border border-zinc-700 text-[10px] font-semibold text-zinc-200 flex items-center gap-1 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
              title="Salin seluruh naskah & CTA ke clipboard"
            >
              {copiedScript ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-300">Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-cyan-400" />
                  <span className="hidden sm:inline">Salin Naskah</span>
                  <span className="sm:hidden">Salin</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Bottom Row: Auto-VO Controls + 3 Safe 1-Click Action Buttons (Non-destructive) */}
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2 pt-0.5">
          {/* Quick Auto-VO Toggle + Narrator Persona Picker (connected to shared project voice list) */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <label
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#0c0f15] border border-cyan-500/30 hover:border-cyan-400/55 cursor-pointer select-none transition-colors shrink-0"
              title="Otomatis menghasilkan audio narator (VO) di latar belakang saat membuat proyek baru dari MARKETEAM"
            >
              <input
                type="checkbox"
                checked={autoGenerateVo}
                onChange={(e) => onToggleAutoGenerateVo(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-cyan-400 cursor-pointer"
              />
              <span className="text-[11px] font-semibold text-cyan-100 whitespace-nowrap">
                Buat suara VO otomatis
              </span>
            </label>

            <div className="inline-flex items-center gap-1.5 bg-[#0c0f15] border border-zinc-800 rounded-md px-2 py-0.5 min-w-0 max-w-full">
              <Mic className="w-3 h-3 text-indigo-300 shrink-0" />
              <span className="text-[10px] text-zinc-400 whitespace-nowrap hidden sm:inline">
                Suara Narator:
              </span>
              <select
                value={narratorVoiceId}
                onChange={(e) => onChangeNarratorVoiceId(e.target.value as NarratorVoiceId)}
                aria-label="Pilih Suara Narator untuk VO Otomatis"
                className="bg-transparent text-[11px] font-medium text-zinc-100 focus:outline-none cursor-pointer py-0.5 max-w-[205px] sm:max-w-[240px] truncate"
              >
                {NARRATOR_PROVIDER_ORDER.map((provider) => {
                  const groupVoices = NARRATOR_PERSONAS.filter((p) => p.provider === provider);
                  return (
                    <optgroup
                      key={provider}
                      label={NARRATOR_PROVIDER_META[provider].groupLabel}
                      className="bg-slate-950 text-slate-300"
                    >
                      {groupVoices.map((persona) => (
                        <option
                          key={persona.id}
                          value={persona.id}
                          className="bg-slate-900 text-slate-100"
                        >
                          {persona.label}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:flex-wrap w-full xl:w-auto">
            <button
              type="button"
              onClick={() => onUseInExplainer(activeItem)}
              className="px-2.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Buka AI Motion Explainer dan isi prompt otomatis dari naskah MARKETEAM"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden truncate">AI Explainer</span>
              <span className="hidden sm:inline">Gunakan di AI Motion Explainer</span>
            </button>

            <button
              type="button"
              onClick={() => onUseInBrollStudio(activeItem)}
              className="px-2.5 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Buka B-Roll Studio (Gaya Raymond Chin) dan isi naskah + warna brand"
            >
              <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="sm:hidden truncate">B-Roll Studio</span>
              <span className="hidden sm:inline">Gunakan di B-Roll Studio</span>
            </button>

            <button
              type="button"
              onClick={handleCreateProjectClick}
              disabled={isCreatingProject}
              className="col-span-2 sm:col-span-1 px-2.5 py-1.5 rounded-lg bg-[#192231] hover:bg-[#223047] border border-cyan-500/45 text-cyan-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              title={
                autoGenerateVo
                  ? 'Simpan proyek aktif, buat proyek baru berisi [Script: HOOK/BODY/CTA] + caption, lalu buat suara VO otomatis di latar belakang'
                  : 'Simpan proyek aktif terlebih dahulu, lalu buat proyek baru terpisah berisi urutan [Script: HOOK], [Script: BODY], [Script: CTA]'
              }
            >
              <FilePlus2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate">
                {isCreatingProject
                  ? 'Membuat Proyek...'
                  : 'Buat Proyek Baru & Masukkan ke Track Teks'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
