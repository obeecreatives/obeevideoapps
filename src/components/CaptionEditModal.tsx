import React, { useState, useEffect } from 'react';
import { X, Subtitles, Trash2, Check, Sparkles } from 'lucide-react';
import { CaptionItem } from '../types/editor';
import { CAPTION_PRESET_CARDS } from '../constants/libraryPresets';

interface CaptionEditModalProps {
  isOpen: boolean;
  caption: CaptionItem | null;
  duration: number;
  totalCaptionsCount?: number;
  onClose: () => void;
  onSave: (updated: CaptionItem, applyStyleToAll?: boolean) => void;
  onDelete: (id: string) => void;
}

const COLOR_SWATCHES = [
  { hex: '#FACC15', label: 'Kuning' },
  { hex: '#22D3EE', label: 'Cyan' },
  { hex: '#4ADE80', label: 'Hijau' },
  { hex: '#F43F5E', label: 'Merah' },
  { hex: '#A855F7', label: 'Ungu' },
  { hex: '#FFFFFF', label: 'Putih' },
];

export const CaptionEditModal: React.FC<CaptionEditModalProps> = ({
  isOpen,
  caption,
  duration,
  totalCaptionsCount = 1,
  onClose,
  onSave,
  onDelete,
}) => {
  const [text, setText] = useState('');
  const [highlightWord, setHighlightWord] = useState('');
  const [emoji, setEmoji] = useState('');
  const [style, setStyle] = useState<CaptionItem['style']>('alex-hormozi');
  const [color, setColor] = useState('#FACC15');
  const [startSec, setStartSec] = useState(0);
  const [clipDuration, setClipDuration] = useState(2.5);
  const [applyStyleToAll, setApplyStyleToAll] = useState(false);

  useEffect(() => {
    if (!isOpen || !caption) return;
    setText(caption.text || '');
    setHighlightWord(caption.highlightWord || '');
    setEmoji(caption.emoji || '');
    setStyle(caption.style || 'alex-hormozi');
    setColor(caption.color || '#FACC15');
    setStartSec(Number(Math.max(0, caption.startSec).toFixed(2)));
    setClipDuration(Number(Math.max(0.3, caption.endSec - caption.startSec).toFixed(2)));
    setApplyStyleToAll(false);
  }, [isOpen, caption]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || !caption) return null;

  const safeMaxDuration = Math.max(5, duration || 15);
  const safeStartNum = Number.isFinite(startSec) ? Math.max(0, startSec) : 0;
  const safeDurNum = Number.isFinite(clipDuration) ? Math.max(0.3, clipDuration) : 1.5;
  const computedEnd = Number(
    Math.min(safeMaxDuration, Math.max(safeStartNum + 0.3, safeStartNum + safeDurNum)).toFixed(2)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim() || 'Teks Subtitle';
    const clampedStart = Number(
      Math.max(0, Math.min(Math.max(0, safeMaxDuration - 0.3), safeStartNum)).toFixed(2)
    );
    const clampedEnd = Number(
      Math.min(safeMaxDuration, Math.max(clampedStart + 0.3, clampedStart + safeDurNum)).toFixed(2)
    );

    onSave(
      {
        ...caption,
        text: cleaned,
        highlightWord: highlightWord.trim() || undefined,
        emoji: emoji.trim() || undefined,
        style,
        color,
        startSec: clampedStart,
        endSec: clampedEnd,
      },
      applyStyleToAll
    );
    onClose();
  };

  // Render preview text with optional highlight word
  const renderPreviewText = () => {
    const raw = (text.trim() || 'Preview Teks Subtitle') + (emoji.trim() ? ` ${emoji.trim()}` : '');
    const hw = highlightWord.trim();
    if (!hw) return <span>{raw}</span>;

    const escaped = hw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = raw.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === hw.toLowerCase() ? (
        <span
          key={idx}
          style={{
            color: style === 'alex-hormozi' ? color : '#090b0f',
            backgroundColor: style === 'alex-hormozi' ? 'transparent' : color,
            padding: style === 'alex-hormozi' ? '0' : '0 4px',
            borderRadius: style === 'alex-hormozi' ? '0' : '4px',
          }}
          className="font-extrabold"
        >
          {part}
        </span>
      ) : (
        <span key={idx}>{part}</span>
      )
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#14161b] border border-zinc-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-zinc-800/90 flex items-center justify-between bg-[#111318]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center">
              <Subtitles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-zinc-100">Edit Detail Teks / Subtitle</h2>
              <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                {startSec.toFixed(1)}s – {computedEnd.toFixed(1)}s ({(computedEnd - startSec).toFixed(1)}s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body (noValidate avoids browser step-mismatch errors on 2-decimal timestamps) */}
        <form onSubmit={handleSubmit} noValidate className="overflow-y-auto p-4 space-y-4 text-xs">
          {/* Live Visual Preview Box */}
          <div className="rounded-lg border border-zinc-800 bg-gradient-to-b from-[#0b0d12] via-[#131722] to-[#0b0d12] p-5 flex flex-col items-center justify-center min-h-[108px] relative overflow-hidden">
            <span className="absolute top-2 left-2.5 text-[10px] font-medium text-zinc-500">
              Preview Langsung
            </span>
            <div
              className={`text-center max-w-[92%] leading-snug transition-all ${
                style === 'alex-hormozi'
                  ? 'text-lg sm:text-xl font-black uppercase tracking-tight text-white drop-shadow-[0_3px_0_rgba(0,0,0,0.95)]'
                  : style === 'neon-glow'
                  ? 'text-base sm:text-lg font-extrabold tracking-wide text-white'
                  : style === 'clean-minimal'
                  ? 'text-sm sm:text-base font-semibold text-white bg-black/80 px-3.5 py-1.5 rounded-lg border border-zinc-700/80'
                  : 'text-base sm:text-lg font-extrabold text-white bg-zinc-900/85 px-3 py-1 rounded-md border'
              }`}
              style={
                style === 'neon-glow'
                  ? { textShadow: `0 0 12px ${color}, 0 0 24px ${color}88` }
                  : style === 'karaoke'
                  ? { borderColor: `${color}88` }
                  : undefined
              }
            >
              {renderPreviewText()}
            </div>
          </div>

          {/* Subtitle Text */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-zinc-300 block">
              Isi Teks Subtitle
            </label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              placeholder="Ketik teks subtitle di sini..."
              className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none resize-none"
              autoFocus
            />
          </div>

          {/* Highlight Word & Emoji */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-400" />
                Kata Sorotan (Opsional)
              </label>
              <input
                type="text"
                value={highlightWord}
                onChange={(e) => setHighlightWord(e.target.value)}
                placeholder="Contoh: RAHASIA"
                className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-zinc-300 block">
                Emoji Tambahan (Opsional)
              </label>
              <input
                type="text"
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                placeholder="Contoh: 🔥 💡 🚀"
                className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none"
              />
            </div>
          </div>

          {/* Style Picker */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-zinc-300 block">
              Gaya Tampilan Teks
            </label>
            <div className="grid grid-cols-2 gap-2">
              {CAPTION_PRESET_CARDS.map((preset) => {
                const isSelected = style === preset.style;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setStyle(preset.style)}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200'
                        : 'bg-[#1a1d24] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-zinc-100">{preset.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-0.5 line-clamp-1">{preset.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color Swatches */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-zinc-300 block">Warna Aksen</label>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_SWATCHES.map((swatch) => {
                const active = color.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setColor(swatch.hex)}
                    className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 text-[11px] cursor-pointer transition-colors ${
                      active
                        ? 'bg-zinc-800 border-white text-white font-semibold'
                        : 'bg-[#1a1d24] border-zinc-800 text-zinc-400 hover:border-zinc-600'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-black/40"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <span>{swatch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Apply Style & Color to All Captions Toggle */}
          {totalCaptionsCount > 1 && (
            <label
              className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors cursor-pointer select-none ${
                applyStyleToAll
                  ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-100'
                  : 'bg-[#0d0f13] border-zinc-800 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <span>Terapkan gaya & warna ini ke SEMUA subtitle ({totalCaptionsCount} klip)</span>
                </div>
                <p className="text-[10px] text-zinc-400">
                  Mengubah tampilan seluruh subtitle di timeline sekaligus tanpa mengubah isi teks atau timing klip lain.
                </p>
              </div>
              <input
                type="checkbox"
                checked={applyStyleToAll}
                onChange={(e) => setApplyStyleToAll(e.target.checked)}
                className="w-4 h-4 accent-cyan-400 rounded cursor-pointer shrink-0"
              />
            </label>
          )}

          {/* Timing Controls */}
          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-zinc-800/80">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-400 block">
                Waktu Mulai (detik)
              </label>
              <input
                type="number"
                min={0}
                max={Math.max(0, Number((safeMaxDuration - 0.3).toFixed(2)))}
                step="any"
                value={startSec}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setStartSec(Number.isFinite(val) ? Math.max(0, val) : 0);
                }}
                className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-1.5 font-mono tabular-nums text-xs text-zinc-100 outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-400 block">
                Durasi Tampil (detik)
              </label>
              <input
                type="number"
                min={0.3}
                max={safeMaxDuration}
                step="any"
                value={clipDuration}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setClipDuration(Number.isFinite(val) ? Math.max(0.3, val) : 0.5);
                }}
                className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-1.5 font-mono tabular-nums text-xs text-zinc-100 outline-none"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-zinc-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onDelete(caption.id);
                onClose();
              }}
              className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-medium text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan Teks</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
