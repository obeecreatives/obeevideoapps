import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Play,
  Square,
  Download,
  Trash2,
  Volume2,
  VolumeX,
  Loader2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { CaptionItem, NarratorTrack, NarratorVoiceId } from '../types/editor';
import {
  NARRATOR_PERSONAS,
  NARRATOR_PROVIDER_META,
  NARRATOR_PROVIDER_ORDER,
  getNarratorPersona,
} from '../constants/narratorVoices';
import {
  TtsProvidersStatus,
  downloadNarratorWav,
  fetchTtsProvidersStatus,
} from '../services/captionVoiceover';

interface CaptionNarratorCardProps {
  captions: CaptionItem[];
  currentTime: number;
  selectedCaptionId?: string | null;
  narratorTrack?: NarratorTrack | null;
  hasBgm?: boolean;
  isGenerating?: boolean;
  errorMessage?: string | null;
  selectedVoiceId: NarratorVoiceId;
  onChangeVoiceId: (voiceId: NarratorVoiceId) => void;
  onGenerateAll: (options: { voiceId: NarratorVoiceId; alignTiming: boolean }) => Promise<void>;
  onGenerateSelected: (options: {
    voiceId: NarratorVoiceId;
    caption: CaptionItem;
  }) => Promise<void>;
  onUpdateNarratorTrack?: (updates: Partial<NarratorTrack>) => void;
  onRemoveNarratorTrack?: () => void;
}

export const CaptionNarratorCard: React.FC<CaptionNarratorCardProps> = ({
  captions,
  currentTime,
  selectedCaptionId,
  narratorTrack,
  hasBgm,
  isGenerating = false,
  errorMessage,
  selectedVoiceId,
  onChangeVoiceId,
  onGenerateAll,
  onGenerateSelected,
  onUpdateNarratorTrack,
  onRemoveNarratorTrack,
}) => {
  const [alignTiming, setAlignTiming] = useState(true);
  const [isAuditioning, setIsAuditioning] = useState(false);
  const [providerStatus, setProviderStatus] = useState<TtsProvidersStatus | null>(null);
  const auditionAudioRef = useRef<HTMLAudioElement | null>(null);

  const activePersona = getNarratorPersona(selectedVoiceId);
  const activeTrackPersona = narratorTrack ? getNarratorPersona(narratorTrack.voiceId) : null;

  useEffect(() => {
    let active = true;
    fetchTtsProvidersStatus().then((status) => {
      if (active) setProviderStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  // Pick the explicitly selected caption, or the caption under the playhead, or the first caption
  const targetSingleCaption =
    captions.find((c) => c.id === selectedCaptionId) ||
    captions.find((c) => currentTime >= c.startSec && currentTime <= c.endSec) ||
    captions[0] ||
    null;

  // Stop audition playback if narrator URL changes, export starts, or component unmounts
  useEffect(() => {
    const stopAudition = () => {
      const audio = auditionAudioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      setIsAuditioning(false);
    };

    stopAudition();
    window.addEventListener('obeemotion:stop-audition', stopAudition);
    return () => {
      window.removeEventListener('obeemotion:stop-audition', stopAudition);
      if (auditionAudioRef.current) {
        auditionAudioRef.current.pause();
      }
    };
  }, [narratorTrack?.url]);

  // Keep audition audio volume in sync live when user drags slider or mutes
  useEffect(() => {
    const audio = auditionAudioRef.current;
    if (!audio || !narratorTrack) return;
    audio.volume = narratorTrack.muted ? 0 : Math.max(0, Math.min(1, narratorTrack.volume));
  }, [narratorTrack?.volume, narratorTrack?.muted]);

  const handleToggleAudition = () => {
    if (!narratorTrack?.url) return;
    if (!auditionAudioRef.current) {
      auditionAudioRef.current = new Audio();
      auditionAudioRef.current.onended = () => setIsAuditioning(false);
      auditionAudioRef.current.onerror = () => setIsAuditioning(false);
    }
    const audio = auditionAudioRef.current;
    if (isAuditioning) {
      audio.pause();
      audio.currentTime = 0;
      setIsAuditioning(false);
    } else {
      audio.src = narratorTrack.url;
      audio.volume = narratorTrack.muted ? 0 : Math.min(1, narratorTrack.volume);
      audio.currentTime = 0;
      audio
        .play()
        .then(() => setIsAuditioning(true))
        .catch(() => setIsAuditioning(false));
    }
  };

  const volPercent = Math.round((narratorTrack?.volume ?? 1) * 100);

  return (
    <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-950/60 via-slate-900/90 to-slate-900/95 border border-indigo-500/30 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
            <Mic className="w-3.5 h-3.5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-indigo-200 leading-tight">
              Suara Narator AI (TTS)
            </p>
            <p className="text-[9.5px] text-slate-400 leading-tight">
              Edge Neural Gratis • ElevenLabs • Gemini TTS
            </p>
          </div>
        </div>
        {narratorTrack && (
          <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
            {narratorTrack.duration.toFixed(1)}d
          </span>
        )}
      </div>

      {/* Persona Selector (Grouped by TTS Engine) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-[10px] font-semibold text-slate-300">
            Persona &amp; Engine Suara
          </label>
          <span
            className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border ${
              activePersona.provider === 'edge'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                : activePersona.provider === 'elevenlabs'
                ? 'bg-amber-500/15 text-amber-200 border-amber-500/35'
                : 'bg-indigo-500/15 text-indigo-200 border-indigo-400/35'
            }`}
          >
            {NARRATOR_PROVIDER_META[activePersona.provider].shortBadge}
          </span>
        </div>
        <select
          value={selectedVoiceId}
          onChange={(e) => onChangeVoiceId(e.target.value as NarratorVoiceId)}
          disabled={isGenerating}
          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/90 border border-slate-700/80 text-[11px] font-medium text-slate-100 focus:outline-none focus:border-indigo-400 disabled:opacity-50"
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
        <p className="text-[9.5px] text-slate-400 leading-snug">
          {activePersona.usage}
        </p>
        {activePersona.provider === 'elevenlabs' &&
          providerStatus &&
          !providerStatus.elevenlabs && (
            <p className="text-[9.5px] text-amber-200/95 bg-amber-500/10 border border-amber-500/30 rounded-md px-2 py-1 leading-snug">
              Butuh <span className="font-mono font-semibold">ELEVENLABS_API_KEY</span> di Environment Variables Vercel (daftar gratis 10.000 karakter/bulan di elevenlabs.io).
            </p>
          )}
      </div>

      {/* Auto-Align Timing Checkbox */}
      <label className="flex items-start gap-2 cursor-pointer select-none p-1.5 rounded-lg bg-slate-950/50 border border-slate-800/80 hover:border-indigo-500/30 transition">
        <input
          type="checkbox"
          checked={alignTiming}
          onChange={(e) => setAlignTiming(e.target.checked)}
          disabled={isGenerating}
          className="mt-0.5 w-3.5 h-3.5 rounded accent-indigo-500 cursor-pointer"
        />
        <span className="text-[10px] text-slate-300 leading-snug">
          Selaraskan timing caption otomatis dengan durasi audio narator
        </span>
      </label>

      {/* Action Buttons */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => onGenerateAll({ voiceId: selectedVoiceId, alignTiming })}
          disabled={isGenerating || captions.length === 0}
          className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition shadow-sm shadow-indigo-950/50 cursor-pointer disabled:cursor-not-allowed"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Merender Suara {activePersona.shortName}...
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              Bacakan Semua Caption (Narator AI)
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (targetSingleCaption) {
              onGenerateSelected({
                voiceId: selectedVoiceId,
                caption: targetSingleCaption,
              });
            }
          }}
          disabled={isGenerating || !targetSingleCaption}
          title={
            targetSingleCaption
              ? `Uji 1 blok: "${targetSingleCaption.text.slice(0, 48)}"`
              : 'Belum ada caption di timeline'
          }
          className="w-full py-1.5 px-2.5 rounded-lg bg-slate-800/85 hover:bg-slate-700/85 disabled:opacity-45 text-slate-200 border border-slate-700/80 text-[10.5px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:cursor-not-allowed"
        >
          <Mic className="w-3 h-3 text-indigo-300" />
          Bacakan Caption Terpilih
        </button>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="p-2 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-200 text-[10px] flex items-start gap-1.5 leading-snug">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Active Narrator Audio Controls */}
      {narratorTrack && (
        <div className="pt-2 border-t border-slate-800/90 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold text-emerald-200 truncate">
                  {narratorTrack.voiceLabel}
                </p>
                <p className="text-[9px] text-slate-400 truncate">
                  {narratorTrack.mode === 'all'
                    ? 'Semua Caption • Sinkron Timeline & Export'
                    : `Blok Terpilih (@${narratorTrack.startSec.toFixed(1)}d)`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleAudition}
                title={isAuditioning ? 'Hentikan pratinjau suara' : 'Putar pratinjau suara narator'}
                className={`p-1.5 rounded-md border transition cursor-pointer ${
                  isAuditioning
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200 hover:bg-indigo-500/30'
                }`}
              >
                {isAuditioning ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const ext = activeTrackPersona?.audioExtension || 'wav';
                  downloadNarratorWav(
                    narratorTrack.url,
                    `narator-${narratorTrack.voiceId}.${ext}`
                  );
                }}
                title={`Unduh audio narator (.${activeTrackPersona?.audioExtension || 'wav'})`}
                className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition cursor-pointer"
              >
                <Download className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (auditionAudioRef.current) {
                    auditionAudioRef.current.pause();
                  }
                  setIsAuditioning(false);
                  onRemoveNarratorTrack?.();
                }}
                title="Hapus audio narator"
                className="p-1.5 rounded-md bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 transition cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Narrator Volume 0 - 150% */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateNarratorTrack?.({ muted: !narratorTrack.muted })
              }
              title={narratorTrack.muted ? 'Bunyikan narator' : 'Bisukan narator'}
              className="text-slate-300 hover:text-white transition cursor-pointer"
            >
              {narratorTrack.muted || narratorTrack.volume === 0 ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-indigo-300" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={150}
              step={5}
              value={narratorTrack.muted ? 0 : volPercent}
              onChange={(e) => {
                const nextPct = Number(e.target.value);
                onUpdateNarratorTrack?.({
                  volume: Number((nextPct / 100).toFixed(2)),
                  muted: nextPct === 0,
                });
              }}
              className="flex-1 h-1.5 accent-indigo-500 cursor-pointer"
            />
            <span className="text-[10px] font-mono text-slate-300 w-9 text-right">
              {narratorTrack.muted ? '0%' : `${volPercent}%`}
            </span>
          </div>

          {hasBgm && !narratorTrack.muted && (
            <p className="text-[9.5px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-md px-2 py-1">
              Auto-Ducking aktif: BGM otomatis mengecil -10 dB saat narator berbicara.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
