import React, { useState, useEffect } from 'react';
import { X, FileText, Trash2, Check, Subtitles, Video, Volume2 } from 'lucide-react';
import { ScriptItem, ScriptPhase } from '../types/editor';

interface ScriptEditModalProps {
  isOpen: boolean;
  script: ScriptItem | null;
  duration: number;
  onClose: () => void;
  onSave: (updated: ScriptItem) => void;
  onDelete: (id: string) => void;
  onConvertToCaption: (script: ScriptItem) => void;
}

const PHASE_OPTIONS: { id: ScriptPhase; label: string; color: string }[] = [
  { id: 'hook', label: 'Hook 3 Detik', color: '#f43f5e' },
  { id: 'problem', label: 'Masalah / Konflik', color: '#f59e0b' },
  { id: 'data', label: 'Bukti Data', color: '#38bdf8' },
  { id: 'cta', label: 'Call to Action', color: '#10b981' },
  { id: 'custom', label: 'Kustom', color: '#a855f7' },
];

const SCRIPT_COLORS = [
  '#f43f5e',
  '#f59e0b',
  '#38bdf8',
  '#10b981',
  '#a855f7',
  '#ec4899',
];

export const ScriptEditModal: React.FC<ScriptEditModalProps> = ({
  isOpen,
  script,
  duration,
  onClose,
  onSave,
  onDelete,
  onConvertToCaption,
}) => {
  const [title, setTitle] = useState('');
  const [phase, setPhase] = useState<ScriptPhase>('hook');
  const [narration, setNarration] = useState('');
  const [visualCue, setVisualCue] = useState('');
  const [audioCue, setAudioCue] = useState('');
  const [color, setColor] = useState('#38bdf8');
  const [startSec, setStartSec] = useState(0);
  const [clipDuration, setClipDuration] = useState(4);

  useEffect(() => {
    if (!isOpen || !script) return;
    setTitle(script.title || '');
    setPhase(script.phase || 'custom');
    setNarration(script.narration || '');
    setVisualCue(script.visualCue || '');
    setAudioCue(script.audioCue || '');
    setColor(script.color || '#38bdf8');
    setStartSec(Number(Math.max(0, script.startSec).toFixed(2)));
    setClipDuration(Number(Math.max(0.5, script.endSec - script.startSec).toFixed(2)));
  }, [isOpen, script]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || !script) return null;

  const safeMaxDuration = Math.max(5, duration || 15);
  const computedEnd = Number(
    Math.min(safeMaxDuration, Math.max(startSec + 0.5, startSec + clipDuration)).toFixed(2)
  );

  const buildUpdatedScript = (): ScriptItem => {
    const clampedStart = Number(
      Math.max(0, Math.min(Math.max(0, safeMaxDuration - 0.5), startSec)).toFixed(2)
    );
    const clampedEnd = Number(
      Math.min(safeMaxDuration, Math.max(clampedStart + 0.5, clampedStart + clipDuration)).toFixed(2)
    );
    return {
      ...script,
      title: title.trim() || 'Segmen Script',
      phase,
      narration: narration.trim(),
      visualCue: visualCue.trim(),
      audioCue: audioCue.trim(),
      color,
      startSec: clampedStart,
      endSec: clampedEnd,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(buildUpdatedScript());
    onClose();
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
            <div
              className="w-8 h-8 rounded-lg border flex items-center justify-center"
              style={{
                backgroundColor: `${color}22`,
                borderColor: `${color}66`,
                color,
              }}
            >
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-zinc-100">Edit Detail Script & Narasi</h2>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 space-y-4 text-xs">
          {/* Title + Phase */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-zinc-300 block">
              Judul Segmen Script
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Hook Pembuka"
              className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-2 text-sm text-zinc-100 outline-none"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-zinc-300 block">
              Fase Struktur Konten
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PHASE_OPTIONS.map((opt) => {
                const active = phase === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPhase(opt.id);
                      setColor(opt.color);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-zinc-800 border-cyan-400 text-white font-semibold'
                        : 'bg-[#1a1d24] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Narration */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-zinc-300">
                Naskah Narasi / Dialog
              </label>
              <button
                type="button"
                onClick={() => {
                  const updated = buildUpdatedScript();
                  onSave(updated);
                  onConvertToCaption(updated);
                }}
                disabled={!narration.trim()}
                className="text-[11px] font-medium text-cyan-400 hover:text-cyan-300 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                title="Salin naskah ini menjadi klip subtitle di track Teks"
              >
                <Subtitles className="w-3.5 h-3.5" />
                <span>Jadikan Subtitle (Teks)</span>
              </button>
            </div>
            <textarea
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              rows={3}
              placeholder="Tulis kalimat narasi yang diucapkan presenter..."
              className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-2 text-xs text-zinc-100 leading-relaxed outline-none resize-none"
            />
          </div>

          {/* Visual & Audio Cues */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1">
                <Video className="w-3 h-3 text-cyan-400" />
                Arahan Visual / B-Roll
              </label>
              <input
                type="text"
                value={visualCue}
                onChange={(e) => setVisualCue(e.target.value)}
                placeholder="Contoh: Kliping Berita + zoom punch"
                className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1">
                <Volume2 className="w-3 h-3 text-emerald-400" />
                Arahan Audio / SFX
              </label>
              <input
                type="text"
                value={audioCue}
                onChange={(e) => setAudioCue(e.target.value)}
                placeholder="Contoh: Whoosh + riser lembut"
                className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none"
              />
            </div>
          </div>

          {/* Marker Color & Timing */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-zinc-800/80 items-end">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-400 block">Warna Klip</label>
              <div className="flex items-center gap-1.5 h-8">
                {SCRIPT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                      color.toLowerCase() === hex.toLowerCase()
                        ? 'ring-2 ring-white scale-110'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Pilih warna ${hex}`}
                  />
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-400 block">
                Mulai (detik)
              </label>
              <input
                type="number"
                min={0}
                max={Math.max(0, Number((safeMaxDuration - 0.5).toFixed(2)))}
                step={0.1}
                value={startSec}
                onChange={(e) => setStartSec(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-1.5 font-mono tabular-nums text-xs text-zinc-100 outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-400 block">
                Durasi (detik)
              </label>
              <input
                type="number"
                min={0.5}
                max={safeMaxDuration}
                step={0.1}
                value={clipDuration}
                onChange={(e) => setClipDuration(Math.max(0.5, parseFloat(e.target.value) || 0.5))}
                className="w-full bg-[#0d0f13] border border-zinc-800 focus:border-cyan-400 rounded-lg px-3 py-1.5 font-mono tabular-nums text-xs text-zinc-100 outline-none"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-zinc-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onDelete(script.id);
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
                <span>Simpan Script</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
