import React, { useState, useRef } from 'react';
import {
  FolderOpen,
  Layers,
  Subtitles,
  FileText,
  Upload,
  Camera,
  Presentation,
  Wand2,
  Plus,
  Trash2,
  Loader2,
  Film,
  Pencil,
  Newspaper,
  TrendingUp,
  Hash,
  GitBranch,
  ImagePlus,
  GripVertical,
  Zap,
  AlertTriangle,
  BarChart3,
  Megaphone,
  MessageCircle,
  AtSign,
  Search,
  ListChecks,
  Music,
  Volume2,
  VolumeX,
  Repeat,
  AudioLines,
  AlertCircle,
  CheckCircle2,
  LayoutDashboard,
  Quote,
  Copy,
  Check,
  Sparkles,
  Bell,
  PieChart,
  BookOpen,
  ListOrdered,
  Globe,
  UserCheck,
} from 'lucide-react';
import {
  AspectRatio,
  BgmTrack,
  BrollItem,
  CaptionItem,
  CaptionTextCase,
  DocumentaryBrollTemplate,
  LibraryDragPayload,
  NarratorTrack,
  NarratorVoiceId,
  ScriptItem,
  ScriptPhase,
  StoryboardScene,
  VideoClip,
} from '../types/editor';
import {
  BROLL_PRESET_CARDS,
  CAPTION_PRESET_CARDS,
  LIBRARY_DRAG_MIME,
  SCRIPT_PRESET_CARDS,
} from '../constants/libraryPresets';
import { CAPTION_TEXT_CASE_OPTIONS } from '../constants/narratorVoices';
import { requestSmartCaptions, requestStoryboard } from '../services/aiDirector';
import { StockBrollPanel, InsertedStockBrollPayload } from './StockBrollPanel';
import { CaptionNarratorCard } from './CaptionNarratorCard';

interface LeftLibraryPanelProps {
  videoClips: VideoClip[];
  captions: CaptionItem[];
  brolls: BrollItem[];
  scripts: ScriptItem[];
  duration: number;
  currentTime: number;
  hasActiveExplainer: boolean;
  bgmTrack?: BgmTrack | null;
  audioDucking?: boolean;
  onUploadCustomVideos: (files: File[]) => void;
  onUploadBgm?: (file: File) => void;
  onUpdateBgm?: (updated: BgmTrack) => void;
  onRemoveBgm?: () => void;
  onAutoCaptionFromAudio?: (
    style: CaptionItem['style'],
    options?: { applyImmediately?: boolean }
  ) => Promise<{
    ok: boolean;
    count?: number;
    transcript?: string;
    clipCount?: number;
    error?: string;
    wasTrimmed?: boolean;
  }>;
  rawTranscript?: string;
  transcriptSpan?: { startOffsetSec: number; durationSec: number; clipCount: number } | null;
  onChangeRawTranscript?: (text: string) => void;
  onApplyRawTranscript?: (text: string, style: CaptionItem['style']) => number;
  onSendTranscriptToBrollAI?: (text: string) => void;
  onOpenRecorder: () => void;
  onOpenExplainer: () => void;
  onOpenDocumentaryBroll: () => void;
  onOpenCharacterStudio?: (tab?: 'scene' | 'character') => void;
  onUpdateCaptions: (captions: CaptionItem[]) => void;
  onApplyCaptionStyleToAll?: (patch: {
    style?: CaptionItem['style'];
    color?: string;
    textCase?: CaptionTextCase;
  }) => void;
  narratorTrack?: NarratorTrack | null;
  narratorVoiceId?: NarratorVoiceId;
  isGeneratingNarrator?: boolean;
  narratorError?: string | null;
  onChangeNarratorVoiceId?: (voiceId: NarratorVoiceId) => void;
  onGenerateAllNarrator?: (options: {
    voiceId: NarratorVoiceId;
    alignTiming: boolean;
  }) => Promise<void>;
  onGenerateSingleNarrator?: (options: {
    voiceId: NarratorVoiceId;
    caption: CaptionItem;
  }) => Promise<void>;
  onUpdateNarratorTrack?: (updates: Partial<NarratorTrack>) => void;
  onRemoveNarratorTrack?: () => void;
  onEditCaption?: (item: CaptionItem) => void;
  onDeleteCaption: (id: string) => void;
  onEditBroll?: (item: BrollItem) => void;
  onDeleteBroll: (id: string) => void;
  onEditScript?: (item: ScriptItem) => void;
  onDeleteScript?: (id: string) => void;
  onDeleteClip: (id: string) => void;
  aspectRatio?: AspectRatio;
  onInsertStockBroll?: (payload: InsertedStockBrollPayload) => Promise<void> | void;
  onInsertLibraryItem: (payload: LibraryDragPayload, startSec?: number) => void;
  onLibraryDragStart?: (kind: LibraryDragPayload['kind']) => void;
  onLibraryDragEnd?: () => void;
  onSeek: (time: number) => void;
}

const renderBrollIcon = (template: DocumentaryBrollTemplate, color: string) => {
  const style = { color };
  switch (template) {
    case 'newspaper-highlight':
      return <Newspaper className="w-4 h-4 shrink-0" style={style} />;
    case 'chart-trend':
      return <TrendingUp className="w-4 h-4 shrink-0" style={style} />;
    case 'big-counter':
      return <Hash className="w-4 h-4 shrink-0" style={style} />;
    case 'timeline-vs':
      return <GitBranch className="w-4 h-4 shrink-0" style={style} />;
    case 'chat-bubble':
      return <MessageCircle className="w-4 h-4 shrink-0" style={style} />;
    case 'quote-tweet':
      return <AtSign className="w-4 h-4 shrink-0" style={style} />;
    case 'search-bar':
      return <Search className="w-4 h-4 shrink-0" style={style} />;
    case 'checklist-steps':
      return <ListChecks className="w-4 h-4 shrink-0" style={style} />;
    case 'dashboard-mockup':
      return <LayoutDashboard className="w-4 h-4 shrink-0" style={style} />;
    case 'kinetic-quote':
      return <Quote className="w-4 h-4 shrink-0" style={style} />;
    case 'notification-pop':
      return <Bell className="w-4 h-4 shrink-0" style={style} />;
    case 'donut-progress':
      return <PieChart className="w-4 h-4 shrink-0" style={style} />;
    case 'definition-card':
      return <BookOpen className="w-4 h-4 shrink-0" style={style} />;
    case 'step-progress':
      return <ListOrdered className="w-4 h-4 shrink-0" style={style} />;
    case 'browser-scroll':
      return <Globe className="w-4 h-4 shrink-0" style={style} />;
    case 'photo-cutout':
    default:
      return <ImagePlus className="w-4 h-4 shrink-0" style={style} />;
  }
};

const renderScriptPhaseIcon = (phase: ScriptPhase, color: string) => {
  const style = { color };
  switch (phase) {
    case 'hook':
      return <Zap className="w-4 h-4 shrink-0" style={style} />;
    case 'problem':
      return <AlertTriangle className="w-4 h-4 shrink-0" style={style} />;
    case 'data':
      return <BarChart3 className="w-4 h-4 shrink-0" style={style} />;
    case 'cta':
    default:
      return <Megaphone className="w-4 h-4 shrink-0" style={style} />;
  }
};

export const LeftLibraryPanel: React.FC<LeftLibraryPanelProps> = ({
  videoClips,
  captions,
  brolls,
  scripts,
  duration,
  currentTime,
  hasActiveExplainer,
  bgmTrack,
  audioDucking = false,
  onUploadCustomVideos,
  onUploadBgm,
  onUpdateBgm,
  onRemoveBgm,
  onAutoCaptionFromAudio,
  rawTranscript = '',
  transcriptSpan = null,
  onChangeRawTranscript,
  onApplyRawTranscript,
  onSendTranscriptToBrollAI,
  onOpenRecorder,
  onOpenExplainer,
  onOpenDocumentaryBroll,
  onOpenCharacterStudio,
  onUpdateCaptions,
  onApplyCaptionStyleToAll,
  onEditCaption,
  onDeleteCaption,
  onEditBroll,
  onDeleteBroll,
  onEditScript,
  onDeleteScript,
  onDeleteClip,
  aspectRatio = '16:9',
  onInsertStockBroll,
  onInsertLibraryItem,
  onLibraryDragStart,
  onLibraryDragEnd,
  narratorTrack,
  narratorVoiceId = 'nadia',
  isGeneratingNarrator = false,
  narratorError = null,
  onChangeNarratorVoiceId,
  onGenerateAllNarrator,
  onGenerateSingleNarrator,
  onUpdateNarratorTrack,
  onRemoveNarratorTrack,
  onSeek,
}) => {
  const [activeTab, setActiveTab] = useState<'media' | 'broll' | 'text' | 'script'>('media');
  const [brollSubTab, setBrollSubTab] = useState<'stock' | 'motion'>('stock');
  const [selectedCaptionId, setSelectedCaptionId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgmInputRef = useRef<HTMLInputElement>(null);

  // Captions state
  const [captionTopic, setCaptionTopic] = useState('AI Video Director & Automasi');
  const [isGeneratingCaptions, setIsGeneratingCaptions] = useState(false);
  const [autoCaptionStyle, setAutoCaptionStyle] = useState<CaptionItem['style']>('alex-hormozi');
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [transcribeMode, setTranscribeMode] = useState<'apply' | 'review'>('apply');
  const [showRawTranscriptEditor, setShowRawTranscriptEditor] = useState(false);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [autoCaptionFeedback, setAutoCaptionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Storyboard state
  const [storyboardConcept, setStoryboardConcept] = useState('Revolusi Pembuatan Video dengan AI');
  const [storyboardScenes, setStoryboardScenes] = useState<StoryboardScene[]>([]);
  const [isGeneratingStoryboard, setIsGeneratingStoryboard] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      onUploadCustomVideos(files);
      e.target.value = '';
    }
  };

  const handleBgmFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onUploadBgm) {
      onUploadBgm(file);
      e.target.value = '';
    }
  };

  const handleTriggerAudioAutoCaption = async (
    applyImmediately: boolean,
    switchToTextTab: boolean = false
  ) => {
    if (!onAutoCaptionFromAudio || isTranscribingAudio) return;
    setIsTranscribingAudio(true);
    setTranscribeMode(applyImmediately ? 'apply' : 'review');
    setAutoCaptionFeedback(null);
    try {
      const res = await onAutoCaptionFromAudio(autoCaptionStyle, { applyImmediately });
      if (res.ok) {
        setShowRawTranscriptEditor(true);
        if (switchToTextTab) {
          setActiveTab('text');
        }
        const clipNote =
          res.clipCount && res.clipCount > 1 ? ` dari ${res.clipCount} klip V1` : '';
        if (!applyImmediately) {
          setAutoCaptionFeedback({
            type: 'success',
            text: res.wasTrimmed
              ? `Transkrip mentah siap${clipNote} (2m45d pertama). Cek/edit ejaan di bawah lalu klik Pasang Subtitle.`
              : `Transkrip mentah siap${clipNote}! Cek/edit teks di bawah lalu klik Pasang Subtitle (B-Roll & potongan tetap aman).`,
          });
        } else {
          setAutoCaptionFeedback({
            type: 'success',
            text: res.wasTrimmed
              ? `${res.count || 0} subtitle dipasang${clipNote} (2m45d pertama). Bisa tetap diedit di kotak Transkrip Mentah.`
              : `${res.count || 0} subtitle dipasang${clipNote} tanpa mengubah B-Roll atau potongan video!`,
          });
        }
      } else {
        setAutoCaptionFeedback({
          type: 'error',
          text: res.error || 'Gagal mentranskripsi suara video.',
        });
      }
    } catch (err: any) {
      setAutoCaptionFeedback({
        type: 'error',
        text: err?.message || 'Gagal mentranskripsi suara video.',
      });
    } finally {
      setIsTranscribingAudio(false);
    }
  };

  const handleApplyEditedTranscript = () => {
    if (!onApplyRawTranscript || !rawTranscript.trim()) return;
    const count = onApplyRawTranscript(rawTranscript, autoCaptionStyle);
    if (count > 0) {
      setAutoCaptionFeedback({
        type: 'success',
        text: `${count} subtitle diperbarui dari transkrip editanmu (B-Roll & potongan tetap utuh).`,
      });
    }
  };

  const handleCopyRawTranscript = async () => {
    if (!rawTranscript.trim()) return;
    try {
      await navigator.clipboard.writeText(rawTranscript);
      setCopiedTranscript(true);
      setTimeout(() => setCopiedTranscript(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleLoadTranscriptFromCaptions = () => {
    if (!onChangeRawTranscript || captions.length === 0) return;
    const merged = [...captions]
      .sort((a, b) => a.startSec - b.startSec)
      .map((c) => c.text.trim())
      .filter(Boolean)
      .join(' ');
    onChangeRawTranscript(merged);
    setShowRawTranscriptEditor(true);
  };

  const startLibraryDrag = (e: React.DragEvent, payload: LibraryDragPayload) => {
    const serialized = JSON.stringify(payload);
    e.dataTransfer.setData(LIBRARY_DRAG_MIME, serialized);
    e.dataTransfer.setData('text/plain', serialized);
    e.dataTransfer.effectAllowed = 'copy';
    onLibraryDragStart?.(payload.kind);
  };

  const handleGenerateCaptions = async () => {
    setIsGeneratingCaptions(true);
    try {
      const res = await requestSmartCaptions(duration, captionTopic);
      if (res.captions && res.captions.length > 0) {
        const formatted: CaptionItem[] = res.captions.map((c: any, idx: number) => ({
          id: `ai-cap-${Date.now()}-${idx}`,
          text: c.text,
          startSec: c.startSec,
          endSec: c.endSec,
          style: c.style || 'alex-hormozi',
          color: c.color || '#FACC15',
          highlightWord: c.highlightWord,
          emoji: c.emoji,
        }));
        onUpdateCaptions(formatted);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsGeneratingCaptions(false);
    }
  };

  const handleGenerateStoryboard = async () => {
    setIsGeneratingStoryboard(true);
    try {
      const res = await requestStoryboard(
        storyboardConcept,
        'Kreator Konten & Startup Founders',
        'TikTok & YouTube'
      );
      if (res.storyboard) {
        setStoryboardScenes(res.storyboard);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsGeneratingStoryboard(false);
    }
  };

  const tabs = [
    { id: 'media' as const, label: 'Media', icon: FolderOpen },
    { id: 'broll' as const, label: 'B-Roll', icon: Layers },
    { id: 'text' as const, label: 'Teks', icon: Subtitles },
    { id: 'script' as const, label: 'Script', icon: FileText },
  ];

  return (
    <div className="w-full h-full bg-[#16181d] flex flex-col overflow-hidden text-zinc-100">
      {/* CapCut-style Top Icon+Label Tab Bar */}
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

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* TAB 1: MEDIA IMPORT & DRAGGABLE CLIPS */}
        {activeTab === 'media' && (
          <div className="space-y-3">
            {/* Compact Action Buttons */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2 rounded-lg border border-dashed border-zinc-700 hover:border-cyan-400 bg-[#1a1d24] hover:bg-[#1f242e] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
                title="Impor video MP4, WebM, MOV"
              >
                <Upload className="w-4 h-4 text-cyan-400" />
                <span className="text-[11px] font-semibold text-zinc-100 whitespace-nowrap">Impor</span>
              </button>

              <button
                type="button"
                onClick={onOpenRecorder}
                className="p-2 rounded-lg bg-[#1a1d24] hover:bg-[#222630] border border-zinc-800 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
                title="Rekam dari Webcam & Mic"
              >
                <Camera className="w-4 h-4 text-rose-400" />
                <span className="text-[11px] font-semibold text-zinc-100 whitespace-nowrap">Rekam</span>
              </button>

              <button
                type="button"
                onClick={onOpenExplainer}
                className={`p-2 rounded-lg border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  hasActiveExplainer
                    ? 'bg-emerald-950/30 border-emerald-500/40 hover:bg-emerald-950/50'
                    : 'bg-[#1a1d24] hover:bg-[#222630] border-zinc-800'
                }`}
                title="Buat video explainer dari prompt"
              >
                <Presentation className="w-4 h-4 text-cyan-400" />
                <span className="text-[11px] font-semibold text-zinc-100 whitespace-nowrap">
                  {hasActiveExplainer ? 'Explainer' : 'Prompt AI'}
                </span>
              </button>
            </div>

            {/* Compact Pre-Production Shortcut: Character Studio & Scene/Video Prompt Builder */}
            {onOpenCharacterStudio && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenCharacterStudio('scene')}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-[#161a23] hover:bg-[#1e2431] border border-cyan-500/30 hover:border-cyan-400/60 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  title="Buat Prompt Foto Natural & Google Flow (Veo) dengan KTP Karakter konsisten"
                >
                  <UserCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="text-[11px] font-semibold text-cyan-100 truncate">
                    Karakter & Prompt Adegan
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCharacterStudio('character')}
                  className="py-2 px-2.5 rounded-lg bg-[#1a1d24] hover:bg-[#232733] border border-amber-500/30 hover:border-amber-400/60 text-[11px] font-semibold text-amber-200 transition-colors cursor-pointer shrink-0"
                  title="Kelola KTP Visual Karakter per Brand"
                >
                  KTP
                </button>
              </div>
            )}

            {/* Loaded Clips List (Draggable to Timeline + Quick Add) */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium">
                <span>Klip Media ({videoClips.length})</span>
                <span className="text-[10px] text-zinc-500">Seret ke timeline / klik +</span>
              </div>

              <div className="space-y-1.5">
                {videoClips.map((clip, idx) => {
                  const payload: LibraryDragPayload = {
                    kind: 'media',
                    clipId: clip.id,
                    title: clip.title,
                    sourceUrl: clip.sourceUrl,
                    sourceDuration: clip.sourceDuration || clip.duration,
                  };
                  return (
                    <div
                      key={clip.id}
                      draggable
                      onDragStart={(e) => startLibraryDrag(e, payload)}
                      onDragEnd={() => onLibraryDragEnd?.()}
                      onClick={() => onSeek(clip.startSec)}
                      title="Seret ke timeline untuk menyisipkan klip, atau klik untuk preview"
                      className="p-2 rounded-lg bg-[#1a1d24] hover:bg-[#222630] border border-zinc-800/80 hover:border-cyan-500/50 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing transition-colors group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400 shrink-0" />
                        <div className="w-7 h-7 rounded bg-indigo-500/15 text-indigo-300 flex items-center justify-center shrink-0">
                          <Film className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-200 truncate">
                            {idx + 1}. {clip.title}
                          </div>
                          <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                            {clip.startSec.toFixed(1)}s – {(clip.startSec + clip.duration).toFixed(1)}s
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInsertLibraryItem(payload);
                          }}
                          className="p-1 rounded bg-zinc-800/80 hover:bg-cyan-400 text-zinc-300 hover:text-black cursor-pointer transition-colors"
                          title="Tambahkan salinan klip ini ke akhir track V1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        {videoClips.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteClip(clip.id);
                            }}
                            className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                            title="Hapus klip"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick Shortcut: Extract Raw Transcript / Caption Directly from Footage */}
            {onAutoCaptionFromAudio && videoClips.length > 0 && (
              <div className="pt-2.5 border-t border-zinc-800/80">
                <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-950/30 to-[#12151c] border border-cyan-500/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-200">
                      <AudioLines className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>Ekstrak Transkrip Footage</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[9px] font-mono text-zinc-400 shrink-0">
                      {videoClips.length} klip V1
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-400 leading-snug">
                    Ambil naskah ucapan dari semua klip video di timeline (audio proxy ringan) untuk dicek/diedit dulu tanpa mengubah B-Roll atau potongan.
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleTriggerAudioAutoCaption(false, true)}
                      disabled={isTranscribingAudio}
                      className="flex-1 py-1.5 px-2.5 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-black font-bold rounded-lg text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isTranscribingAudio ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Mengekstrak Audio...</span>
                        </>
                      ) : (
                        <>
                          <FileText className="w-3.5 h-3.5" />
                          <span>Ekstrak Transkrip</span>
                        </>
                      )}
                    </button>
                    {rawTranscript.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowRawTranscriptEditor(true);
                          setActiveTab('text');
                        }}
                        className="py-1.5 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-cyan-300 text-[10px] font-semibold cursor-pointer shrink-0"
                        title="Buka editor transkrip mentah di tab Teks"
                      >
                        Lihat Naskah
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Real Background Music (BGM) Track Section */}
            {onUploadBgm && (
              <div className="pt-2.5 border-t border-zinc-800/80 space-y-2">
                <input
                  ref={bgmInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg"
                  onChange={handleBgmFileChange}
                  className="hidden"
                />
                <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium">
                  <span className="flex items-center gap-1.5 text-zinc-300">
                    <Music className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Musik Latar (BGM)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => bgmInputRef.current?.click()}
                    className="text-[10px] font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{bgmTrack ? 'Ganti Audio' : 'Impor MP3/WAV'}</span>
                  </button>
                </div>

                {bgmTrack ? (
                  <div className="p-2.5 rounded-lg bg-[#141918] border border-emerald-700/45 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-emerald-200 truncate">
                          {bgmTrack.title}
                        </div>
                        <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                          {bgmTrack.duration.toFixed(1)}s
                          {audioDucking ? ' · Ducking aktif' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBgm?.({ ...bgmTrack, loop: !bgmTrack.loop })
                          }
                          className={`p-1 rounded transition-colors cursor-pointer ${
                            bgmTrack.loop
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                          title={bgmTrack.loop ? 'Loop aktif (ulang otomatis)' : 'Loop mati'}
                        >
                          <Repeat className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBgm?.({ ...bgmTrack, muted: !bgmTrack.muted })
                          }
                          className={`p-1 rounded transition-colors cursor-pointer ${
                            bgmTrack.muted
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'text-zinc-300 hover:text-white'
                          }`}
                          title={bgmTrack.muted ? 'Nyalakan BGM' : 'Bisukan BGM'}
                        >
                          {bgmTrack.muted ? (
                            <VolumeX className="w-3.5 h-3.5" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBgm?.()}
                          className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                          title="Hapus musik BGM"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-zinc-400 shrink-0">Vol</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={bgmTrack.volume}
                        onChange={(e) =>
                          onUpdateBgm?.({
                            ...bgmTrack,
                            volume: parseFloat(e.target.value),
                            muted: false,
                          })
                        }
                        aria-label="Volume Musik BGM"
                        className="flex-1 accent-emerald-400 h-1 cursor-pointer"
                      />
                      <span className="text-[10px] font-mono tabular-nums text-emerald-300 w-8 text-right">
                        {Math.round(bgmTrack.volume * 100)}%
                      </span>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => bgmInputRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-lg border border-dashed border-zinc-800 hover:border-emerald-500/60 bg-[#14161b] hover:bg-[#171d1c] text-[11px] text-zinc-400 hover:text-emerald-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Music className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Tambah Musik Latar (MP3 / WAV)</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: B-ROLL (STOK VIDEO/FOTO ONLINE + MOTION GRAPHIC PRESETS) */}
        {activeTab === 'broll' && (
          <div className="space-y-3">
            {/* Sub-tab Switcher: Stok B-Roll vs Motion Graphic */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0f1115] border border-zinc-800/90">
              <button
                type="button"
                onClick={() => setBrollSubTab('stock')}
                className={`py-1.5 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  brollSubTab === 'stock'
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>Stok B-Roll</span>
              </button>
              <button
                type="button"
                onClick={() => setBrollSubTab('motion')}
                className={`py-1.5 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  brollSubTab === 'motion'
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Motion Graphic</span>
              </button>
            </div>

            {onOpenCharacterStudio && (
              <button
                type="button"
                onClick={() => onOpenCharacterStudio('scene')}
                className="w-full py-1.5 px-2.5 rounded-lg bg-[#141822] hover:bg-[#1b2230] border border-cyan-500/30 hover:border-cyan-400/60 text-[11px] font-semibold text-cyan-200 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                title="Susun prompt foto & video Google Flow terarah dengan KTP Karakter aktif"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <UserCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">Prompt Adegan & KTP Karakter</span>
                </span>
                <span className="text-[10px] text-amber-300 shrink-0">Buka →</span>
              </button>
            )}

            {brollSubTab === 'stock' && onInsertStockBroll ? (
              <StockBrollPanel
                aspectRatio={aspectRatio}
                currentTime={currentTime}
                onInsertStockBroll={onInsertStockBroll}
              />
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-200">Gaya Motion Graphic</span>
                  <span className="text-[10px] text-zinc-500">Seret ke timeline / +</span>
                </div>

                {/* Ready-to-Use Draggable B-Roll Preset Cards */}
                <div className="grid grid-cols-2 gap-2">
                  {BROLL_PRESET_CARDS.map((card) => {
                    const payload: LibraryDragPayload = {
                      kind: 'broll',
                      template: card.template,
                    };
                    return (
                      <div
                        key={card.template}
                        draggable
                        onDragStart={(e) => startLibraryDrag(e, payload)}
                        onDragEnd={() => onLibraryDragEnd?.()}
                        title={`Seret "${card.name}" ke timeline atau klik tombol + untuk sisipkan di ${currentTime.toFixed(1)}s`}
                        className="relative p-2.5 rounded-xl bg-[#111318] hover:bg-[#191d26] border border-zinc-800/90 hover:border-cyan-400/70 transition-all cursor-grab active:cursor-grabbing group flex flex-col justify-between min-h-[96px]"
                      >
                        <div className="flex items-start justify-between gap-1 mb-1.5">
                          <div className="w-7 h-7 rounded-lg bg-[#1a1d24] border border-zinc-800 flex items-center justify-center">
                            {renderBrollIcon(card.template, card.accentColor)}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInsertLibraryItem(payload);
                            }}
                            className="w-6 h-6 rounded-md bg-zinc-800/90 hover:bg-cyan-400 text-zinc-300 hover:text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            title={`Tambah ${card.name} di ${currentTime.toFixed(1)}s`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div>
                          <div className="text-xs font-bold text-zinc-100 leading-tight mb-0.5">
                            {card.name}
                          </div>
                          <p className="text-[10px] text-zinc-400 leading-snug line-clamp-2">
                            {card.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}

                  {/* Compact AI Auto-Generate Launcher */}
                  <button
                    type="button"
                    onClick={onOpenDocumentaryBroll}
                    className="p-2.5 rounded-xl bg-amber-400/10 hover:bg-amber-400/20 border border-dashed border-amber-400/50 text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[96px]"
                  >
                    <div className="w-7 h-7 rounded-lg bg-amber-400/20 text-amber-300 flex items-center justify-center">
                      <Wand2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-amber-300 leading-tight mb-0.5">
                        Auto-Generate AI
                      </div>
                      <p className="text-[10px] text-amber-200/75 leading-snug line-clamp-2">
                        Buat 3–5 klip otomatis dari naskah
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Active B-Roll List on Timeline */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium">
                <span>B-Roll di Timeline ({brolls.length})</span>
                {brolls.length > 0 && (
                  <span className="text-[10px] text-zinc-500">Double-klik untuk edit</span>
                )}
              </div>
              {brolls.length === 0 ? (
                <div className="text-center py-3.5 text-[11px] text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
                  Seret kartu di atas ke timeline atau klik tombol +.
                </div>
              ) : (
                brolls.map((b) => {
                  const tmpl = b.type === 'documentary' ? b.motionGraphic?.template : null;
                  const tmplText =
                    tmpl === 'newspaper-highlight'
                      ? 'Kliping'
                      : tmpl === 'chart-trend'
                      ? 'Grafik'
                      : tmpl === 'big-counter'
                      ? 'Counter'
                      : tmpl === 'timeline-vs'
                      ? b.motionGraphic?.timelineMode === 'pros-cons'
                        ? 'Pro/Kontra'
                        : 'Timeline/VS'
                      : tmpl === 'photo-cutout'
                      ? 'Kolase'
                      : tmpl === 'chat-bubble'
                      ? 'Chat'
                      : tmpl === 'quote-tweet'
                      ? 'Post Sosmed'
                      : tmpl === 'search-bar'
                      ? 'Search'
                      : tmpl === 'checklist-steps'
                      ? 'Checklist'
                      : tmpl === 'dashboard-mockup'
                      ? 'Dashboard'
                      : tmpl === 'kinetic-quote'
                      ? 'Kinetik'
                      : tmpl === 'notification-pop'
                      ? 'Notifikasi'
                      : tmpl === 'donut-progress'
                      ? 'Donat %'
                      : tmpl === 'definition-card'
                      ? 'Definisi'
                      : tmpl === 'step-progress'
                      ? 'Progress'
                      : tmpl === 'browser-scroll'
                      ? 'Browser'
                      : b.type === 'video'
                      ? 'Video B-Roll'
                      : b.type === 'image'
                      ? 'Gambar B-Roll'
                      : 'Visual';
                  return (
                    <div
                      key={b.id}
                      onClick={() => onSeek(Number((b.startSec + Math.min(0.8, b.duration * 0.4)).toFixed(2)))}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onEditBroll?.(b);
                      }}
                      title="Klik untuk preview · Double-klik atau klik pensil untuk edit"
                      className="p-2 rounded-lg bg-[#1a1d24] hover:bg-[#222630] border border-zinc-800/80 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-200 truncate">{b.title}</div>
                        <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                          {tmplText} · {b.startSec.toFixed(1)}s–{(b.startSec + b.duration).toFixed(1)}s
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {onEditBroll && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditBroll(b);
                            }}
                            className="p-1 text-zinc-400 hover:text-cyan-400 cursor-pointer"
                            title="Edit detail B-Roll"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteBroll(b.id);
                          }}
                          className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                          title="Hapus B-Roll"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: TEKS / SUBTITLE STYLE PRESET GRID + DRAG & DROP */}
        {activeTab === 'text' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">Preset Gaya Teks</span>
              <span className="text-[10px] text-zinc-500">Seret ke timeline / +</span>
            </div>

            {/* 4 Draggable Subtitle Style Cards */}
            <div className="grid grid-cols-2 gap-2">
              {CAPTION_PRESET_CARDS.map((card) => {
                const payload: LibraryDragPayload = {
                  kind: 'caption',
                  style: card.style,
                  presetLabel: card.name,
                  sampleText: card.sampleText,
                  color: card.color,
                  highlightWord: card.highlightWord,
                  emoji: card.emoji,
                };
                return (
                  <div
                    key={card.id}
                    draggable
                    onDragStart={(e) => startLibraryDrag(e, payload)}
                    onDragEnd={() => onLibraryDragEnd?.()}
                    title={`Seret "${card.name}" ke timeline atau klik + untuk sisipkan di ${currentTime.toFixed(1)}s`}
                    className="p-2.5 rounded-xl bg-[#111318] hover:bg-[#191d26] border border-zinc-800/90 hover:border-cyan-400/70 transition-all cursor-grab active:cursor-grabbing flex flex-col justify-between min-h-[96px]"
                  >
                    <div className="flex items-start justify-between gap-1 mb-1.5">
                      {/* Mini visual sample of the caption style */}
                      <div
                        className={`px-1.5 py-0.5 rounded text-[10px] font-black tracking-tight leading-tight ${
                          card.style === 'alex-hormozi'
                            ? 'bg-zinc-900 uppercase'
                            : card.style === 'neon-glow'
                            ? 'bg-zinc-950'
                            : card.style === 'clean-minimal'
                            ? 'bg-black/90 text-white border border-zinc-700 font-semibold'
                            : 'bg-zinc-900 border'
                        }`}
                        style={
                          card.style === 'alex-hormozi'
                            ? { color: card.color }
                            : card.style === 'neon-glow'
                            ? { color: '#ffffff', textShadow: `0 0 8px ${card.color}` }
                            : card.style === 'karaoke'
                            ? { color: card.color, borderColor: `${card.color}66` }
                            : undefined
                        }
                      >
                        Aa
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInsertLibraryItem(payload);
                        }}
                        className="w-6 h-6 rounded-md bg-zinc-800/90 hover:bg-cyan-400 text-zinc-300 hover:text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        title={`Tambah ${card.name} di ${currentTime.toFixed(1)}s`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-zinc-100 leading-tight mb-0.5">
                        {card.name}
                      </div>
                      <p className="text-[10px] text-zinc-400 leading-snug line-clamp-2">
                        {card.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Real AI Auto-Caption & Editable Raw Transcript from All V1 Video Clips */}
            {onAutoCaptionFromAudio && (
              <div className="pt-2.5 border-t border-zinc-800/80 space-y-2">
                <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-950/35 to-[#12151c] border border-cyan-500/35 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                      <AudioLines className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>Ekstrak Caption dari Footage</span>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-zinc-900/90 border border-cyan-500/25 text-[9px] font-mono text-cyan-300 shrink-0">
                      {videoClips.length} klip V1
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-400 leading-snug">
                    Membaca audio ringan dari seluruh urutan klip V1 di timeline tanpa mengubah B-Roll, motion graphic, warna, atau potongan video.
                  </p>

                  {/* Style selector */}
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'alex-hormozi', label: 'Hormozi' },
                        { id: 'clean-minimal', label: 'Minimal' },
                        { id: 'neon-glow', label: 'Neon' },
                        { id: 'karaoke', label: 'Karaoke' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAutoCaptionStyle(opt.id)}
                        className={`py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                          autoCaptionStyle === opt.id
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                            : 'bg-[#0f1115] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Two explicit modes: Direct Apply vs Extract to Raw Transcript first */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleTriggerAudioAutoCaption(true, false)}
                      disabled={isTranscribingAudio || videoClips.length === 0}
                      className="py-2 px-2.5 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-black font-bold rounded-lg text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isTranscribingAudio && transcribeMode === 'apply' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>Mentranskripsi...</span>
                        </>
                      ) : (
                        <>
                          <AudioLines className="w-3.5 h-3.5 shrink-0" />
                          <span>Ekstrak & Pasang</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerAudioAutoCaption(false, false)}
                      disabled={isTranscribingAudio || videoClips.length === 0}
                      className="py-2 px-2.5 bg-[#0f1115] hover:bg-zinc-800 disabled:opacity-60 border border-cyan-500/45 text-cyan-200 font-semibold rounded-lg text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isTranscribingAudio && transcribeMode === 'review' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>Mengekstrak...</span>
                        </>
                      ) : (
                        <>
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span>Ke Transkrip Dulu</span>
                        </>
                      )}
                    </button>
                  </div>

                  {autoCaptionFeedback && (
                    <div
                      className={`p-2 rounded-lg text-[10px] flex items-start gap-1.5 leading-snug ${
                        autoCaptionFeedback.type === 'success'
                          ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                          : 'bg-rose-500/10 border border-rose-500/30 text-rose-300'
                      }`}
                    >
                      {autoCaptionFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                      )}
                      <span>{autoCaptionFeedback.text}</span>
                    </div>
                  )}

                  {/* Raw Transcript Editor Toggle & Panel */}
                  {(showRawTranscriptEditor || rawTranscript.trim().length > 0) ? (
                    <div className="pt-2 border-t border-cyan-500/20 space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-bold text-zinc-200 flex items-center gap-1">
                          <FileText className="w-3 h-3 text-cyan-400" />
                          <span>Transkrip Mentah</span>
                          {transcriptSpan && (
                            <span className="text-[9px] font-mono text-zinc-400 font-normal">
                              ({transcriptSpan.durationSec.toFixed(1)}s)
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1">
                          {captions.length > 0 && !rawTranscript.trim() && (
                            <button
                              type="button"
                              onClick={handleLoadTranscriptFromCaptions}
                              className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[9px] text-zinc-300 cursor-pointer"
                            >
                              Muat dari Timeline
                            </button>
                          )}
                          {rawTranscript.trim().length > 0 && (
                            <button
                              type="button"
                              onClick={handleCopyRawTranscript}
                              className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[10px] text-zinc-300 flex items-center gap-1 cursor-pointer"
                              title="Salin seluruh naskah transkrip"
                            >
                              {copiedTranscript ? (
                                <>
                                  <Check className="w-2.5 h-2.5 text-emerald-400" />
                                  <span className="text-emerald-300">Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-2.5 h-2.5" />
                                  <span>Salin</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      <textarea
                        rows={4}
                        value={rawTranscript}
                        onChange={(e) => onChangeRawTranscript?.(e.target.value)}
                        placeholder="Hasil transkrip ucapan akan muncul di sini. Koreksi ejaan, nama, atau tanda titik/koma sebelum dipasang ke timeline..."
                        className="w-full bg-[#0b0d12] border border-zinc-700 focus:border-cyan-400 rounded-lg p-2 text-[11px] text-zinc-100 leading-relaxed resize-y outline-none"
                      />

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleApplyEditedTranscript}
                          disabled={!rawTranscript.trim()}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-50 border border-emerald-400/50 text-emerald-200 font-bold text-[11px] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Pasang ke Timeline</span>
                        </button>
                        {onSendTranscriptToBrollAI && (
                          <button
                            type="button"
                            onClick={() => onSendTranscriptToBrollAI(rawTranscript)}
                            disabled={!rawTranscript.trim()}
                            className="py-1.5 px-2.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 disabled:opacity-50 border border-amber-400/45 text-amber-200 font-semibold text-[11px] flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
                            title="Gunakan transkrip ini untuk generate B-Roll otomatis di B-Roll Studio"
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>B-Roll AI</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => setShowRawTranscriptEditor(true)}
                        className="text-[10px] text-cyan-300/80 hover:text-cyan-200 underline underline-offset-2 cursor-pointer"
                      >
                        Buka editor transkrip mentah / tempel naskah
                      </button>
                      {captions.length > 0 && (
                        <button
                          type="button"
                          onClick={handleLoadTranscriptFromCaptions}
                          className="text-[10px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                        >
                          Edit massal subtitle
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Compact Topic-based Caption AI Bar */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-400 block">
                Atau Buat dari Topik Teks
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={captionTopic}
                  onChange={(e) => setCaptionTopic(e.target.value)}
                  placeholder="Topik subtitle..."
                  className="flex-1 min-w-0 bg-[#0f1115] border border-zinc-800 focus:border-cyan-400 px-2.5 py-1.5 rounded-md text-xs text-zinc-200 outline-none"
                />
                <button
                  type="button"
                  onClick={handleGenerateCaptions}
                  disabled={isGeneratingCaptions}
                  className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold rounded-md text-xs flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {isGeneratingCaptions ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5 text-cyan-400" />
                  )}
                  <span>AI</span>
                </button>
              </div>
            </div>

            {/* Bulk Style & Color Controls for ALL Captions */}
            {captions.length > 0 && onApplyCaptionStyleToAll && (
              <div className="pt-2 border-t border-zinc-800/80">
                <div className="p-2.5 rounded-xl bg-[#111318] border border-zinc-800/90 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-zinc-200">
                      Ubah Gaya Semua Subtitle
                    </span>
                    <span className="text-[10px] font-mono text-cyan-300">
                      {captions.length} klip
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'alex-hormozi', label: 'Hormozi' },
                        { id: 'clean-minimal', label: 'Minimal' },
                        { id: 'neon-glow', label: 'Neon' },
                        { id: 'karaoke', label: 'Karaoke' },
                      ] as const
                    ).map((opt) => {
                      const allMatch = captions.every((c) => c.style === opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onApplyCaptionStyleToAll({ style: opt.id })}
                          className={`py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                            allMatch
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                              : 'bg-[#0b0d12] border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                          }`}
                          title={`Terapkan gaya ${opt.label} ke seluruh ${captions.length} subtitle`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-1.5 pt-0.5">
                    <span className="text-[10px] text-zinc-400 shrink-0">Warna aksen:</span>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { hex: '#FACC15', label: 'Kuning' },
                          { hex: '#22D3EE', label: 'Cyan' },
                          { hex: '#4ADE80', label: 'Hijau' },
                          { hex: '#F43F5E', label: 'Merah' },
                          { hex: '#A855F7', label: 'Ungu' },
                          { hex: '#FFFFFF', label: 'Putih' },
                        ] as const
                      ).map((swatch) => {
                        const allColorMatch = captions.every(
                          (c) => (c.color || '#FACC15').toLowerCase() === swatch.hex.toLowerCase()
                        );
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => onApplyCaptionStyleToAll({ color: swatch.hex })}
                            title={`Terapkan warna ${swatch.label} ke semua subtitle`}
                            className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${
                              allColorMatch
                                ? 'ring-2 ring-white ring-offset-1 ring-offset-[#111318] scale-110'
                                : 'opacity-80 hover:opacity-100 hover:scale-110'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Caption Casing Selector (KineticFlow style) */}
                  <div className="pt-1 border-t border-zinc-800/70 space-y-1">
                    <span className="block text-[9.5px] text-zinc-400">Kapitalisasi Huruf:</span>
                    <div className="grid grid-cols-4 gap-1">
                      {CAPTION_TEXT_CASE_OPTIONS.map((opt) => {
                        const allCaseMatch =
                          captions.length > 0 &&
                          captions.every((c) => (c.textCase || (c.style === 'alex-hormozi' ? 'uppercase' : 'as-typed')) === opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onApplyCaptionStyleToAll({ textCase: opt.id })}
                            title={`Ubah kapitalisasi semua subtitle menjadi ${opt.label}`}
                            className={`px-1.5 py-1 rounded text-[9.5px] font-semibold border transition cursor-pointer ${
                              allCaseMatch
                                ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Suara Narator AI (TTS) Card */}
            {onGenerateAllNarrator && onGenerateSingleNarrator && onChangeNarratorVoiceId && (
              <CaptionNarratorCard
                captions={captions}
                currentTime={currentTime}
                selectedCaptionId={selectedCaptionId}
                narratorTrack={narratorTrack}
                hasBgm={Boolean(bgmTrack && !bgmTrack.muted)}
                isGenerating={isGeneratingNarrator}
                errorMessage={narratorError}
                selectedVoiceId={narratorVoiceId}
                onChangeVoiceId={onChangeNarratorVoiceId}
                onGenerateAll={onGenerateAllNarrator}
                onGenerateSelected={onGenerateSingleNarrator}
                onUpdateNarratorTrack={onUpdateNarratorTrack}
                onRemoveNarratorTrack={onRemoveNarratorTrack}
              />
            )}

            {/* Active Captions List on Timeline */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium">
                <span>Teks di Timeline ({captions.length})</span>
                {captions.length > 0 && (
                  <span className="text-[10px] text-zinc-500">Double-klik untuk edit</span>
                )}
              </div>
              {captions.length === 0 ? (
                <div className="text-center py-3.5 text-[11px] text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
                  Seret preset gaya teks di atas ke timeline atau klik +.
                </div>
              ) : (
                captions.map((cap) => {
                  const styleBadge =
                    cap.style === 'alex-hormozi'
                      ? 'Hormozi'
                      : cap.style === 'neon-glow'
                      ? 'Neon'
                      : cap.style === 'karaoke'
                      ? 'Karaoke'
                      : 'Minimal';
                  const isSelectedCap = selectedCaptionId === cap.id;
                  return (
                    <div
                      key={cap.id}
                      onClick={() => {
                        setSelectedCaptionId(cap.id);
                        onSeek(cap.startSec);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setSelectedCaptionId(cap.id);
                        onEditCaption?.(cap);
                      }}
                      title="Klik untuk preview & pilih · Double-klik atau klik pensil untuk edit detail"
                      className={`p-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSelectedCap
                          ? 'bg-indigo-500/15 border-indigo-400/60'
                          : 'bg-[#1a1d24] hover:bg-[#222630] border-zinc-800/80'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-200 truncate">{cap.text}</div>
                        <div className="text-[10px] text-zinc-400 font-mono tabular-nums flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: cap.color || '#FACC15' }}
                          />
                          <span>
                            {cap.startSec.toFixed(1)}s–{cap.endSec.toFixed(1)}s
                          </span>
                          <span className="text-[9px] text-zinc-500 font-sans">· {styleBadge}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {onEditCaption && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditCaption(cap);
                            }}
                            className="p-1 text-zinc-400 hover:text-cyan-400 cursor-pointer"
                            title="Edit detail teks"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCaption(cap.id);
                          }}
                          className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                          title="Hapus subtitle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 4: SCRIPT PRESET GRID + STORYBOARD AI + DRAG & DROP */}
        {activeTab === 'script' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">Struktur Script Siap Pakai</span>
              <span className="text-[10px] text-zinc-500">Seret ke timeline / +</span>
            </div>

            {/* 4 Draggable Script Phase Cards */}
            <div className="grid grid-cols-2 gap-2">
              {SCRIPT_PRESET_CARDS.map((card) => {
                const payload: LibraryDragPayload = {
                  kind: 'script',
                  phase: card.phase,
                  title: card.title,
                  narration: card.narration,
                  visualCue: card.visualCue,
                  audioCue: card.audioCue,
                  color: card.color,
                  duration: card.duration,
                };
                return (
                  <div
                    key={card.phase}
                    draggable
                    onDragStart={(e) => startLibraryDrag(e, payload)}
                    onDragEnd={() => onLibraryDragEnd?.()}
                    title={`Seret "${card.name}" ke track Script di timeline atau klik +`}
                    className="p-2.5 rounded-xl bg-[#111318] hover:bg-[#191d26] border border-zinc-800/90 hover:border-cyan-400/70 transition-all cursor-grab active:cursor-grabbing flex flex-col justify-between min-h-[96px]"
                  >
                    <div className="flex items-start justify-between gap-1 mb-1.5">
                      <div className="w-7 h-7 rounded-lg bg-[#1a1d24] border border-zinc-800 flex items-center justify-center">
                        {renderScriptPhaseIcon(card.phase, card.color)}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInsertLibraryItem(payload);
                        }}
                        className="w-6 h-6 rounded-md bg-zinc-800/90 hover:bg-cyan-400 text-zinc-300 hover:text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        title={`Tambah ${card.name} di ${currentTime.toFixed(1)}s`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-zinc-100 leading-tight mb-0.5">
                        {card.name}
                      </div>
                      <p className="text-[10px] text-zinc-400 leading-snug line-clamp-2">
                        {card.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Compact AI Storyboard Generator */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-400 block">
                Storyboard AI (Hasilnya bisa diseret ke timeline)
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={storyboardConcept}
                  onChange={(e) => setStoryboardConcept(e.target.value)}
                  placeholder="Konsep video..."
                  className="flex-1 min-w-0 bg-[#0f1115] border border-zinc-800 focus:border-cyan-400 px-2.5 py-1.5 rounded-md text-xs text-zinc-200 outline-none"
                />
                <button
                  type="button"
                  onClick={handleGenerateStoryboard}
                  disabled={isGeneratingStoryboard}
                  className="px-2.5 py-1.5 bg-cyan-400 hover:bg-cyan-300 text-black font-semibold rounded-md text-xs flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {isGeneratingStoryboard ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>Buat</span>
                </button>
              </div>
            </div>

            {storyboardScenes.length > 0 && (
              <div className="space-y-1.5">
                {storyboardScenes.map((sc) => {
                  const phaseColors = ['#f43f5e', '#f59e0b', '#38bdf8', '#10b981', '#a855f7'];
                  const payload: LibraryDragPayload = {
                    kind: 'script',
                    phase: 'custom',
                    title: `Scene ${sc.scene}: ${sc.title}`,
                    narration: sc.narration,
                    visualCue: sc.visualBroll,
                    audioCue: sc.audioCue,
                    color: phaseColors[(sc.scene - 1) % phaseColors.length],
                    duration: 4.0,
                  };
                  return (
                    <div
                      key={sc.scene}
                      draggable
                      onDragStart={(e) => startLibraryDrag(e, payload)}
                      onDragEnd={() => onLibraryDragEnd?.()}
                      title="Seret scene ini ke track Script di timeline atau klik +"
                      className="p-2 rounded-lg bg-[#1a1d24] hover:bg-[#222630] border border-zinc-800 hover:border-cyan-400/60 text-xs space-y-1 cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-semibold text-cyan-300 truncate">
                          Scene {sc.scene}: {sc.title}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInsertLibraryItem(payload);
                          }}
                          className="p-1 rounded bg-zinc-800 hover:bg-cyan-400 text-zinc-200 hover:text-black cursor-pointer shrink-0"
                          title="Tambahkan ke track Script"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <p className="text-zinc-200 text-[11px] leading-snug line-clamp-2">
                        "{sc.narration}"
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Active Script Items on Timeline */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium">
                <span>Script di Timeline ({scripts.length})</span>
                {scripts.length > 0 && (
                  <span className="text-[10px] text-zinc-500">Double-klik untuk edit</span>
                )}
              </div>
              {scripts.length === 0 ? (
                <div className="text-center py-3.5 text-[11px] text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
                  Seret kartu script di atas ke timeline atau klik +.
                </div>
              ) : (
                scripts.map((sc) => (
                  <div
                    key={sc.id}
                    onClick={() => onSeek(sc.startSec)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onEditScript?.(sc);
                    }}
                    title="Klik untuk preview · Double-klik atau klik pensil untuk edit detail"
                    className="p-2 rounded-lg bg-[#1a1d24] hover:bg-[#222630] border border-zinc-800/80 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-200 truncate flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: sc.color }}
                        />
                        <span className="truncate">{sc.title}</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                        {sc.startSec.toFixed(1)}s–{sc.endSec.toFixed(1)}s
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {onEditScript && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditScript(sc);
                          }}
                          className="p-1 text-zinc-400 hover:text-cyan-400 cursor-pointer"
                          title="Edit detail script"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDeleteScript && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteScript(sc.id);
                          }}
                          className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                          title="Hapus script"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
