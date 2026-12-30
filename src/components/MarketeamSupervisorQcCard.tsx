import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  Wand2,
  ChevronDown,
  ChevronUp,
  Info,
  Sparkles,
} from 'lucide-react';
import { AspectRatio, CaptionItem, ScriptItem, VideoClip } from '../types/editor';
import { MARKETEAM_BRAND_PRESETS } from '../types/character';

export type MarketeamQcMode = 'full' | 'rules-only';

export type MarketeamQcRevisionTarget = 'hook' | 'body' | 'cta' | 'full';

export interface MarketeamQcRevisionPayload {
  target: MarketeamQcRevisionTarget;
  label: string;
  text: string;
}

interface MarketeamSupervisorQcCardProps {
  projectTitle: string;
  aspectRatio: AspectRatio;
  workspaceLayout?: 'default' | 'vertical';
  scripts: ScriptItem[];
  captions: CaptionItem[];
  videoClips: VideoClip[];
  defaultBrandName?: string;
  onActiveBrandChange?: (brandName: string) => void;
  onApplyRevision?: (revision: MarketeamQcRevisionPayload) => void;
}

const PRESET_BRANDS = MARKETEAM_BRAND_PRESETS;

const SCORE_DIMENSION_LABELS: Array<{ key: string; label: string }> = [
  { key: 'layer1Rules', label: 'Aturan Dasar' },
  { key: 'brandAlignment', label: 'Selaras Brand' },
  { key: 'audienceRelevance', label: 'Relevansi Audiens' },
  { key: 'toneAndGuardrails', label: 'Tone & Guardrails' },
  { key: 'offerAndConversionClarity', label: 'Hook & Retensi' },
  { key: 'readinessToPublish', label: 'Siap Render Video' },
];

interface NormalizedFinding {
  severity: 'kritis' | 'perhatian' | 'info';
  title: string;
  detail: string;
  recommendation?: string;
}

interface NormalizedSuggestion {
  key: string;
  label: string;
  target: MarketeamQcRevisionTarget;
  text: string;
}

interface NormalizedQcResult {
  verdict: string;
  overallScore: number | null;
  readyForMarketeamQueue: boolean | null;
  modeUsed: string;
  modelUsed: string;
  brandName: string;
  brandSource: string;
  scores: Array<{ key: string; label: string; score: number }>;
  executiveSummary: string;
  strengths: string[];
  findings: NormalizedFinding[];
  suggestions: NormalizedSuggestion[];
}

function asCleanText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function normalizeSeverity(raw: unknown): 'kritis' | 'perhatian' | 'info' {
  const s = asCleanText(raw).toLowerCase();
  if (
    s.includes('crit') ||
    s.includes('kritis') ||
    s.includes('block') ||
    s.includes('high') ||
    s.includes('error') ||
    s.includes('fail')
  ) {
    return 'kritis';
  }
  if (
    s.includes('warn') ||
    s.includes('perhatian') ||
    s.includes('med') ||
    s.includes('revisi') ||
    s.includes('major')
  ) {
    return 'perhatian';
  }
  return 'info';
}

function inferRevisionTarget(labelOrKey: string): MarketeamQcRevisionTarget {
  const lower = labelOrKey.toLowerCase();
  if (lower.includes('hook') || lower.includes('pembuka') || lower.includes('opening')) {
    return 'hook';
  }
  if (lower.includes('cta') || lower.includes('penutup') || lower.includes('closing') || lower.includes('offer')) {
    return 'cta';
  }
  if (lower.includes('body') || lower.includes('isi') || lower.includes('narasi')) {
    return 'body';
  }
  return 'full';
}

function formatSuggestionLabel(rawKey: string): string {
  const map: Record<string, string> = {
    hook: 'Revisi Hook Pembuka',
    body: 'Revisi Isi / Body Script',
    cta: 'Revisi CTA Penutup',
    fullscript: 'Revisi Naskah Lengkap',
    full_script: 'Revisi Naskah Lengkap',
    script: 'Revisi Naskah Lengkap',
    caption: 'Revisi Teks Layar',
    headline: 'Revisi Headline',
    title: 'Revisi Judul',
  };
  const compact = rawKey.toLowerCase().replace(/[\s-]+/g, '_');
  if (map[compact]) return map[compact];
  return rawKey
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function normalizeQcResponse(rawJson: unknown, fallbackBrand: string): NormalizedQcResult | null {
  try {
    if (!rawJson || typeof rawJson !== 'object') return null;
    const envelope = rawJson as Record<string, unknown>;
    const candidate =
      envelope.data && typeof envelope.data === 'object' && !Array.isArray(envelope.data)
        ? (envelope.data as Record<string, unknown>)
        : envelope;

    const verdict = asCleanText(candidate.verdict).toUpperCase();
    if (!verdict) return null;

    const rawScore = Number(candidate.overallScore);
    const overallScore = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(100, Math.round(rawScore)))
      : null;

    const readyForMarketeamQueue =
      typeof candidate.readyForMarketeamQueue === 'boolean'
        ? candidate.readyForMarketeamQueue
        : null;

    // Safely extract brandChecked object { brandName, source } — never render raw object
    let brandName = fallbackBrand;
    let brandSource = '';
    if (
      candidate.brandChecked &&
      typeof candidate.brandChecked === 'object' &&
      !Array.isArray(candidate.brandChecked)
    ) {
      const bc = candidate.brandChecked as Record<string, unknown>;
      brandName = asCleanText(bc.brandName) || fallbackBrand;
      brandSource = asCleanText(bc.source);
    } else if (typeof candidate.brandChecked === 'string' && candidate.brandChecked.trim()) {
      brandName = candidate.brandChecked.trim();
    }

    const rawScores =
      candidate.scores && typeof candidate.scores === 'object' && !Array.isArray(candidate.scores)
        ? (candidate.scores as Record<string, unknown>)
        : {};

    const scores: Array<{ key: string; label: string; score: number }> = [];
    for (const dim of SCORE_DIMENSION_LABELS) {
      const val = Number(rawScores[dim.key]);
      if (Number.isFinite(val)) {
        scores.push({
          key: dim.key,
          label: dim.label,
          score: Math.max(0, Math.min(100, Math.round(val))),
        });
      }
    }

    const strengths: string[] = [];
    if (Array.isArray(candidate.strengths)) {
      for (const item of candidate.strengths) {
        if (typeof item === 'string' && item.trim()) {
          strengths.push(item.trim());
        } else if (item && typeof item === 'object' && !Array.isArray(item)) {
          const obj = item as Record<string, unknown>;
          const text =
            asCleanText(obj.message) ||
            asCleanText(obj.text) ||
            asCleanText(obj.description) ||
            asCleanText(obj.title);
          if (text) strengths.push(text);
        }
      }
    }

    const findings: NormalizedFinding[] = [];
    if (Array.isArray(candidate.findings)) {
      for (const item of candidate.findings) {
        if (typeof item === 'string' && item.trim()) {
          findings.push({
            severity: 'info',
            title: 'Catatan',
            detail: item.trim(),
          });
        } else if (item && typeof item === 'object' && !Array.isArray(item)) {
          const obj = item as Record<string, unknown>;
          const severity = normalizeSeverity(obj.severity ?? obj.level ?? obj.type);
          const title =
            asCleanText(obj.title) ||
            asCleanText(obj.dimension) ||
            asCleanText(obj.category) ||
            asCleanText(obj.rule) ||
            asCleanText(obj.code) ||
            (severity === 'kritis' ? 'Temuan Kritis' : severity === 'perhatian' ? 'Perhatian' : 'Info');
          const detail =
            asCleanText(obj.message) ||
            asCleanText(obj.description) ||
            asCleanText(obj.issue) ||
            asCleanText(obj.reason) ||
            asCleanText(obj.detail);
          const recommendation =
            asCleanText(obj.recommendation) ||
            asCleanText(obj.suggestion) ||
            asCleanText(obj.fix) ||
            asCleanText(obj.action) ||
            undefined;
          if (detail || title) {
            findings.push({
              severity,
              title,
              detail: detail || title,
              recommendation,
            });
          }
        }
      }
    }

    const suggestions: NormalizedSuggestion[] = [];
    const rawSuggestions = candidate.rewrittenSuggestions;
    if (Array.isArray(rawSuggestions)) {
      rawSuggestions.forEach((item, idx) => {
        if (typeof item === 'string' && item.trim()) {
          suggestions.push({
            key: `arr-${idx}`,
            label: rawSuggestions.length > 1 ? `Saran Revisi #${idx + 1}` : 'Saran Revisi',
            target: 'full',
            text: item.trim(),
          });
        } else if (item && typeof item === 'object' && !Array.isArray(item)) {
          const obj = item as Record<string, unknown>;
          const rawLabel =
            asCleanText(obj.label) ||
            asCleanText(obj.section) ||
            asCleanText(obj.field) ||
            asCleanText(obj.target) ||
            asCleanText(obj.title) ||
            `Saran Revisi #${idx + 1}`;
          const text =
            asCleanText(obj.rewritten) ||
            asCleanText(obj.rewrite) ||
            asCleanText(obj.suggested) ||
            asCleanText(obj.suggestion) ||
            asCleanText(obj.text) ||
            asCleanText(obj.content) ||
            asCleanText(obj.value);
          if (text) {
            suggestions.push({
              key: `arr-${idx}-${rawLabel}`,
              label: formatSuggestionLabel(rawLabel),
              target: inferRevisionTarget(rawLabel),
              text,
            });
          }
        }
      });
    } else if (rawSuggestions && typeof rawSuggestions === 'object') {
      Object.entries(rawSuggestions as Record<string, unknown>).forEach(([k, v], idx) => {
        if (typeof v === 'string' && v.trim()) {
          suggestions.push({
            key: `obj-${idx}-${k}`,
            label: formatSuggestionLabel(k),
            target: inferRevisionTarget(k),
            text: v.trim(),
          });
        } else if (Array.isArray(v)) {
          const joined = v
            .map((entry) => asCleanText(entry))
            .filter(Boolean)
            .join('\n');
          if (joined) {
            suggestions.push({
              key: `obj-arr-${idx}-${k}`,
              label: formatSuggestionLabel(k),
              target: inferRevisionTarget(k),
              text: joined,
            });
          }
        }
      });
    }

    return {
      verdict,
      overallScore,
      readyForMarketeamQueue,
      modeUsed: asCleanText(candidate.modeUsed),
      modelUsed: asCleanText(candidate.modelUsed),
      brandName,
      brandSource,
      scores,
      executiveSummary: asCleanText(candidate.executiveSummary),
      strengths,
      findings,
      suggestions,
    };
  } catch {
    return null;
  }
}

export const MarketeamSupervisorQcCard: React.FC<MarketeamSupervisorQcCardProps> = ({
  projectTitle,
  aspectRatio,
  workspaceLayout = 'default',
  scripts,
  captions,
  videoClips,
  defaultBrandName,
  onActiveBrandChange,
  onApplyRevision,
}) => {
  const [brandOption, setBrandOption] = useState<string>('Kaidah Kerja');
  const [customBrand, setCustomBrand] = useState<string>('');
  const [qcMode, setQcMode] = useState<MarketeamQcMode>('full');
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [qcError, setQcError] = useState<string | null>(null);
  const [qcResult, setQcResult] = useState<NormalizedQcResult | null>(null);
  const [isResultExpanded, setIsResultExpanded] = useState<boolean>(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [appliedKey, setAppliedKey] = useState<string | null>(null);

  // Sync default brand smoothly if a MARKETEAM payload or Character Studio changes brand
  useEffect(() => {
    const incoming = (defaultBrandName || '').trim();
    if (!incoming) return;
    const matchedPreset = PRESET_BRANDS.find(
      (b) => b.toLowerCase() === incoming.toLowerCase()
    );
    if (matchedPreset) {
      setBrandOption((prev) => (prev === matchedPreset ? prev : matchedPreset));
    } else {
      setBrandOption((prev) => (prev === 'Custom' ? prev : 'Custom'));
      setCustomBrand((prev) => (prev === incoming ? prev : incoming));
    }
  }, [defaultBrandName]);

  const activeBrandName = useMemo(() => {
    if (brandOption === 'Custom') {
      return customBrand.trim() || 'Custom Brand';
    }
    return brandOption;
  }, [brandOption, customBrand]);

  useEffect(() => {
    if (activeBrandName && activeBrandName !== 'Custom Brand') {
      onActiveBrandChange?.(activeBrandName);
    }
  }, [activeBrandName, onActiveBrandChange]);

  const buildQcPayload = () => {
    const sortedScripts = [...(Array.isArray(scripts) ? scripts : [])].sort(
      (a, b) => a.startSec - b.startSec
    );
    const sortedCaptions = [...(Array.isArray(captions) ? captions : [])].sort(
      (a, b) => a.startSec - b.startSec
    );
    const sortedClips = [...(Array.isArray(videoClips) ? videoClips : [])].sort(
      (a, b) => a.startSec - b.startSec
    );

    const hookScript =
      sortedScripts.find((s) => s.phase === 'hook') || sortedScripts[0] || null;
    const ctaScript =
      [...sortedScripts].reverse().find((s) => s.phase === 'cta') || null;

    const hook = (hookScript?.narration || sortedCaptions[0]?.text || '').trim();
    const cta = (
      ctaScript?.narration ||
      (sortedCaptions.length > 1 ? sortedCaptions[sortedCaptions.length - 1]?.text : '') ||
      ''
    ).trim();

    const bodyFromScripts = sortedScripts
      .map((s) => (s.narration || '').trim())
      .filter(Boolean)
      .join('\n\n');
    const bodyFromCaptions = sortedCaptions
      .map((c) => (c.text || '').trim())
      .filter(Boolean)
      .join('\n');
    const body = bodyFromScripts || bodyFromCaptions;

    const items: Array<{ title: string; headline: string; body: string }> = [];

    if (sortedScripts.length > 0) {
      sortedScripts.forEach((s, idx) => {
        const overlappingCaption = sortedCaptions.find(
          (c) => c.startSec < s.endSec && c.endSec > s.startSec
        );
        items.push({
          title: s.title || `Script ${idx + 1}`,
          headline: overlappingCaption?.text || s.visualCue || '',
          body: s.narration || '',
        });
      });
    } else if (sortedCaptions.length > 0) {
      sortedCaptions.forEach((c, idx) => {
        items.push({
          title: `Teks Layar ${idx + 1}`,
          headline: c.text || '',
          body: c.text || '',
        });
      });
    }

    // Include remaining video clips if space allows (max 20 items total)
    if (items.length < 20 && sortedClips.length > 0) {
      sortedClips.forEach((clip, idx) => {
        if (items.length >= 20) return;
        const capInClip = sortedCaptions
          .filter((c) => c.startSec < clip.startSec + clip.duration && c.endSec > clip.startSec)
          .map((c) => c.text)
          .join(' ');
        items.push({
          title: clip.title || `Klip V1 #${idx + 1}`,
          headline: capInClip,
          body: `Durasi ${clip.duration.toFixed(1)}d (${clip.speed}x)`,
        });
      });
    }

    const layoutLabel = workspaceLayout === 'vertical' ? 'Vertikal' : 'Default';

    return {
      sourceApp: 'obeemotion',
      outputType: 'video-script',
      brandName: activeBrandName,
      mode: qcMode,
      language: 'id',
      payload: {
        title: (projectTitle || 'Proyek obeeMotion').trim(),
        format: `obeeMotion Video Project (${layoutLabel} · ${aspectRatio})`,
        hook,
        body,
        cta,
        items: items.slice(0, 20),
      },
    };
  };

  const handleRunQc = async () => {
    if (isAuditing) return;
    setIsAuditing(true);
    setQcError(null);

    try {
      const requestBody = buildQcPayload();
      if (
        !requestBody.payload.hook &&
        !requestBody.payload.body &&
        !requestBody.payload.cta &&
        requestBody.payload.items.length === 0
      ) {
        setQcError(
          'Belum ada naskah Script atau Teks layar pada proyek ini untuk diaudit.'
        );
        return;
      }

      const response = await fetch('/api/marketeam-qc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const json = await response.json().catch(() => null);

      if (!response.ok) {
        const msg =
          (json && typeof json === 'object' && asCleanText((json as Record<string, unknown>).error)) ||
          (json && typeof json === 'object' && asCleanText((json as Record<string, unknown>).message)) ||
          `Audit MARKETEAM gagal (HTTP ${response.status}).`;
        setQcError(msg);
        return;
      }

      const normalized = normalizeQcResponse(json, activeBrandName);
      if (!normalized) {
        setQcError(
          'Respons MARKETEAM Supervisor QC tidak mengandung verdict yang valid. Coba ulangi audit.'
        );
        return;
      }

      setQcResult(normalized);
      setIsResultExpanded(true);
    } catch (err) {
      setQcError(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke server MARKETEAM Supervisor QC.'
      );
    } finally {
      setIsAuditing(false);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleApplySuggestion = (sug: NormalizedSuggestion) => {
    if (!onApplyRevision) return;
    onApplyRevision({
      target: sug.target,
      label: sug.label,
      text: sug.text,
    });
    setAppliedKey(sug.key);
    setTimeout(() => setAppliedKey((prev) => (prev === sug.key ? null : prev)), 2200);
  };

  const verdictStyle = (() => {
    const v = qcResult?.verdict || '';
    if (v === 'LOLOS' || v === 'PASS' || v === 'APPROVED') {
      return {
        badge: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200',
        bar: 'bg-emerald-400',
        icon: CheckCircle2,
        label: 'LOLOS',
      };
    }
    if (v === 'DITOLAK' || v === 'REJECT' || v === 'REJECTED' || v === 'FAIL') {
      return {
        badge: 'bg-rose-500/20 border-rose-400/60 text-rose-200',
        bar: 'bg-rose-400',
        icon: XCircle,
        label: 'DITOLAK',
      };
    }
    return {
      badge: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
      bar: 'bg-amber-400',
      icon: AlertTriangle,
      label: v || 'PERLU_REVISI',
    };
  })();

  const VerdictIcon = verdictStyle.icon;

  return (
    <div className="pt-3 border-t border-zinc-800/80 space-y-2.5">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>MARKETEAM Supervisor QC</span>
        </span>
        {/* Compact Mode Toggle: Cek Cepat / Audit Penuh */}
        <div
          className="inline-flex items-center rounded-md bg-[#0e1014] border border-zinc-800 p-0.5 text-[10px]"
          role="group"
          aria-label="Mode Audit MARKETEAM"
        >
          <button
            type="button"
            onClick={() => setQcMode('rules-only')}
            disabled={isAuditing}
            className={`px-1.5 py-0.5 rounded font-medium transition-colors cursor-pointer whitespace-nowrap ${
              qcMode === 'rules-only'
                ? 'bg-zinc-700 text-cyan-200'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Cek Cepat
          </button>
          <button
            type="button"
            onClick={() => setQcMode('full')}
            disabled={isAuditing}
            className={`px-1.5 py-0.5 rounded font-medium transition-colors cursor-pointer whitespace-nowrap ${
              qcMode === 'full'
                ? 'bg-cyan-500/25 text-cyan-200'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Audit Penuh
          </button>
        </div>
      </div>

      {/* Brand Selector + Main Action Button */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <select
            value={brandOption}
            onChange={(e) => setBrandOption(e.target.value)}
            disabled={isAuditing}
            aria-label="Brand Aktif QC MARKETEAM"
            className="flex-1 min-w-0 bg-[#0e1014] border border-zinc-800 focus:border-cyan-400 rounded-md px-2 py-1.5 text-[11px] text-zinc-100 outline-none cursor-pointer"
          >
            {PRESET_BRANDS.map((brand) => (
              <option key={brand} value={brand} className="bg-zinc-900 text-zinc-100">
                Brand: {brand}
              </option>
            ))}
            <option value="Custom" className="bg-zinc-900 text-zinc-100">
              Brand: Custom...
            </option>
          </select>

          <button
            type="button"
            onClick={handleRunQc}
            disabled={isAuditing}
            className="px-2.5 py-1.5 rounded-md bg-cyan-400 hover:bg-cyan-300 disabled:bg-zinc-800 disabled:text-zinc-500 text-black text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isAuditing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Mengaudit...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Cek QC MARKETEAM</span>
              </>
            )}
          </button>
        </div>

        {brandOption === 'Custom' && (
          <input
            type="text"
            value={customBrand}
            onChange={(e) => setCustomBrand(e.target.value)}
            disabled={isAuditing}
            placeholder="Ketik nama brand custom..."
            maxLength={120}
            className="w-full bg-[#0e1014] border border-zinc-800 focus:border-cyan-400 rounded-md px-2.5 py-1.5 text-[11px] text-zinc-100 outline-none"
          />
        )}
      </div>

      {/* Error Box (safe, inline, never crashes UI) */}
      {qcError && (
        <div className="p-2 rounded-lg bg-rose-950/45 border border-rose-500/40 text-rose-200 text-[10.5px] leading-snug flex items-start gap-1.5">
          <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
          <span>{qcError}</span>
        </div>
      )}

      {/* QC Result Panel (Null-Safe) */}
      {qcResult && (
        <div className="rounded-lg bg-[#11141b] border border-zinc-800/90 overflow-hidden">
          {/* Summary Bar */}
          <button
            type="button"
            onClick={() => setIsResultExpanded((prev) => !prev)}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-zinc-800/40 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${verdictStyle.badge}`}
              >
                <VerdictIcon className="w-3 h-3 shrink-0" />
                <span>{verdictStyle.label}</span>
              </span>
              {qcResult.overallScore !== null && (
                <span className="font-mono tabular-nums text-xs font-bold text-white shrink-0">
                  {qcResult.overallScore}/100
                </span>
              )}
              <span className="text-[10px] text-zinc-400 truncate">
                {qcResult.brandName}
                {qcResult.brandSource ? ` · ${qcResult.brandSource}` : ''}
              </span>
            </div>
            {isResultExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            )}
          </button>

          {isResultExpanded && (
            <div className="px-2.5 pb-2.5 pt-1 space-y-2.5 border-t border-zinc-800/80 text-[11px]">
              {/* Overall Score Bar & Queue Readiness */}
              {qcResult.overallScore !== null && (
                <div className="space-y-1">
                  <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${verdictStyle.bar}`}
                      style={{ width: `${qcResult.overallScore}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[9.5px] text-zinc-400">
                    <span>
                      {qcResult.readyForMarketeamQueue === true
                        ? 'Siap masuk antrean MARKETEAM'
                        : qcResult.readyForMarketeamQueue === false
                        ? 'Belum siap antrean MARKETEAM'
                        : 'Audit selesai'}
                    </span>
                    {(qcResult.modeUsed || qcResult.modelUsed) && (
                      <span className="font-mono truncate max-w-[150px]">
                        {[qcResult.modeUsed, qcResult.modelUsed].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Executive Summary */}
              {qcResult.executiveSummary && (
                <p className="text-[11px] text-zinc-200 leading-relaxed bg-[#0c0e13] border border-zinc-800/80 rounded-md p-2">
                  {qcResult.executiveSummary}
                </p>
              )}

              {/* 6 Dimension Scores */}
              {qcResult.scores.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5">
                  {qcResult.scores.map((dim) => (
                    <div
                      key={dim.key}
                      className="px-2 py-1.5 rounded bg-[#0c0e13] border border-zinc-800/80 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="text-zinc-400 truncate">{dim.label}</span>
                        <span className="font-mono tabular-nums font-bold text-zinc-100 shrink-0">
                          {dim.score}
                        </span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            dim.score >= 80
                              ? 'bg-emerald-400'
                              : dim.score >= 60
                              ? 'bg-amber-400'
                              : 'bg-rose-400'
                          }`}
                          style={{ width: `${dim.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Strengths */}
              {qcResult.strengths.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold text-emerald-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    <span>Kekuatan ({qcResult.strengths.length})</span>
                  </div>
                  <ul className="space-y-1">
                    {qcResult.strengths.map((item, idx) => (
                      <li
                        key={`str-${idx}`}
                        className="text-[10.5px] text-zinc-300 leading-snug pl-2 border-l-2 border-emerald-500/50"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Findings (Kritis / Perhatian / Info) */}
              {qcResult.findings.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold text-zinc-300">
                    Temuan Audit ({qcResult.findings.length})
                  </div>
                  <div className="space-y-1.5">
                    {qcResult.findings.map((finding, idx) => {
                      const sevClass =
                        finding.severity === 'kritis'
                          ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                          : finding.severity === 'perhatian'
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                          : 'bg-cyan-500/10 border-cyan-500/35 text-cyan-200';
                      const sevLabel =
                        finding.severity === 'kritis'
                          ? 'Kritis'
                          : finding.severity === 'perhatian'
                          ? 'Perhatian'
                          : 'Info';
                      return (
                        <div
                          key={`find-${idx}`}
                          className="p-2 rounded-md bg-[#0c0e13] border border-zinc-800/85 space-y-1"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded border text-[9px] font-bold uppercase ${sevClass}`}
                            >
                              {finding.severity === 'info' && <Info className="w-2.5 h-2.5" />}
                              <span>{sevLabel}</span>
                            </span>
                            <span className="text-[10.5px] font-semibold text-zinc-100">
                              {finding.title}
                            </span>
                          </div>
                          {finding.detail && finding.detail !== finding.title && (
                            <p className="text-[10.5px] text-zinc-300 leading-snug">
                              {finding.detail}
                            </p>
                          )}
                          {finding.recommendation && (
                            <p className="text-[10px] text-cyan-300/90 leading-snug">
                              Saran: {finding.recommendation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Rewritten Suggestions with Salin Revisi & Terapkan ke Script/Teks */}
              {qcResult.suggestions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold text-cyan-300">
                    Saran Revisi Siap Pakai ({qcResult.suggestions.length})
                  </div>
                  <div className="space-y-1.5">
                    {qcResult.suggestions.map((sug) => {
                      const isCopied = copiedKey === sug.key;
                      const isApplied = appliedKey === sug.key;
                      return (
                        <div
                          key={sug.key}
                          className="p-2 rounded-md bg-[#0c0e13] border border-cyan-500/30 space-y-1.5"
                        >
                          <div className="text-[10px] font-semibold text-cyan-200">
                            {sug.label}
                          </div>
                          <p className="text-[10.5px] text-zinc-200 leading-relaxed whitespace-pre-wrap max-h-28 overflow-y-auto pr-1">
                            {sug.text}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleCopyText(sug.key, sug.text)}
                              className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[10px] font-semibold text-zinc-200 flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span className="text-emerald-300">Disalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 text-cyan-400" />
                                  <span>Salin Revisi</span>
                                </>
                              )}
                            </button>

                            {onApplyRevision && (
                              <button
                                type="button"
                                onClick={() => handleApplySuggestion(sug)}
                                className="px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-[10px] font-semibold text-cyan-200 flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                {isApplied ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span className="text-emerald-300">Diterapkan!</span>
                                  </>
                                ) : (
                                  <>
                                    <Wand2 className="w-3 h-3 text-cyan-300" />
                                    <span>Terapkan ke Script/Teks</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
