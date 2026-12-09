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
} from 'lucide-react';
import {
  BrollItem,
  CaptionItem,
  StoryboardScene,
  VideoClip,
} from '../types/editor';
import { requestSmartCaptions, requestStoryboard } from '../services/aiDirector';

interface LeftLibraryPanelProps {
  videoClips: VideoClip[];
  captions: CaptionItem[];
  brolls: BrollItem[];
  duration: number;
  currentTime: number;
  hasActiveExplainer: boolean;
  onUploadCustomVideos: (files: File[]) => void;
  onOpenRecorder: () => void;
  onOpenExplainer: () => void;
  onOpenDocumentaryBroll: () => void;
  onUpdateCaptions: (captions: CaptionItem[]) => void;
  onDeleteCaption: (id: string) => void;
  onAddBroll: (item: BrollItem) => void;
  onEditBroll?: (item: BrollItem) => void;
  onDeleteBroll: (id: string) => void;
  onDeleteClip: (id: string) => void;
  onSeek: (time: number) => void;
}

export const LeftLibraryPanel: React.FC<LeftLibraryPanelProps> = ({
  videoClips,
  captions,
  brolls,
  duration,
  currentTime,
  hasActiveExplainer,
  onUploadCustomVideos,
  onOpenRecorder,
  onOpenExplainer,
  onOpenDocumentaryBroll,
  onUpdateCaptions,
  onDeleteCaption,
  onAddBroll,
  onEditBroll,
  onDeleteBroll,
  onDeleteClip,
  onSeek,
}) => {
  const [activeTab, setActiveTab] = useState<'media' | 'broll' | 'text' | 'script'>('media');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Captions state
  const [captionTopic, setCaptionTopic] = useState('AI Video Director & Automasi');
  const [isGeneratingCaptions, setIsGeneratingCaptions] = useState(false);

  // Storyboard state
  const [storyboardConcept, setStoryboardConcept] = useState('Revolusi Pembuatan Video dengan AI');
  const [storyboardScenes, setStoryboardScenes] = useState<StoryboardScene[]>([]);
  const [isGeneratingStoryboard, setIsGeneratingStoryboard] = useState(false);

  // Quick B-Roll state
  const [brollPrompt, setBrollPrompt] = useState('Neon cyber matrix digital flow');
  const [brollCategory, setBrollCategory] = useState<'tech' | 'city' | 'nature' | 'abstract'>('tech');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      onUploadCustomVideos(files);
      e.target.value = '';
    }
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

  const handleAddQuickBroll = () => {
    const newItem: BrollItem = {
      id: `broll-${Date.now()}`,
      title: brollPrompt.slice(0, 24) || 'B-Roll Visual',
      type: 'procedural',
      url: '',
      startSec: Math.max(0, currentTime),
      duration: 3.5,
      category: brollCategory,
      opacity: 0.9,
      blendMode: 'source-over',
    };
    onAddBroll(newItem);
  };

  const tabs = [
    { id: 'media' as const, label: 'Media', icon: FolderOpen },
    { id: 'broll' as const, label: 'B-Roll', icon: Layers },
    { id: 'text' as const, label: 'Teks', icon: Subtitles },
    { id: 'script' as const, label: 'Script', icon: FileText },
  ];

  return (
    <div className="w-full h-full bg-[#14161b] flex flex-col overflow-hidden text-zinc-100">
      {/* CapCut-style Top Icon+Label Tab Bar */}
      <div className="grid grid-cols-4 border-b border-zinc-800/90 bg-[#111318] shrink-0">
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
        {/* TAB 1: MEDIA IMPORT & AI GENERATOR */}
        {activeTab === 'media' && (
          <div className="space-y-3">
            {/* Import Primary Dropzone Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-4 px-3 rounded-lg border border-dashed border-zinc-700 hover:border-cyan-400 bg-[#1a1d24] hover:bg-[#1f242e] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-lg bg-cyan-400/15 text-cyan-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Upload className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-zinc-100">Impor Video</span>
              <span className="text-[11px] text-zinc-400">MP4, WebM, MOV · Bisa pilih banyak</span>
            </button>

            {/* Quick Studio Creation Tools */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenRecorder}
                className="p-2.5 rounded-lg bg-[#1a1d24] hover:bg-[#222630] border border-zinc-800 text-left transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4 text-rose-400 mb-1.5" />
                <div className="text-xs font-semibold text-zinc-100">Rekam Kamera</div>
                <div className="text-[10px] text-zinc-400">Webcam & Mic</div>
              </button>

              <button
                type="button"
                onClick={onOpenExplainer}
                className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  hasActiveExplainer
                    ? 'bg-emerald-950/30 border-emerald-500/40 hover:bg-emerald-950/50'
                    : 'bg-[#1a1d24] hover:bg-[#222630] border-zinc-800'
                }`}
              >
                <Presentation className="w-4 h-4 text-cyan-400 mb-1.5" />
                <div className="text-xs font-semibold text-zinc-100">
                  {hasActiveExplainer ? 'Edit Explainer' : 'Buat dari Prompt'}
                </div>
                <div className="text-[10px] text-zinc-400">Video + Suara AI</div>
              </button>
            </div>

            {/* Loaded Clips List */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium">
                <span>Klip Proyek ({videoClips.length})</span>
                <span className="font-mono tabular-nums">{duration.toFixed(1)}s</span>
              </div>

              <div className="space-y-1.5">
                {videoClips.map((clip, idx) => (
                  <div
                    key={clip.id}
                    onClick={() => onSeek(clip.startSec)}
                    className="p-2 rounded-md bg-[#1a1d24] hover:bg-[#222630] border border-zinc-800/80 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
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
                    {videoClips.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteClip(clip.id);
                        }}
                        className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer shrink-0"
                        title="Hapus klip"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: B-ROLL & RAYMOND CHIN STUDIO */}
        {activeTab === 'broll' && (
          <div className="space-y-3">
            {/* Raymond Chin Documentary B-Roll Launcher */}
            <div className="p-3 rounded-lg bg-[#1a1d24] border border-amber-500/35 space-y-2">
              <div className="text-xs font-semibold text-amber-300">
                B-Roll Studio (Gaya Raymond Chin)
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Kliping berita ber-stabilo, grafik bisnis animasi, counter angka, timeline VS & kolase foto 60 FPS.
              </p>
              <button
                type="button"
                onClick={onOpenDocumentaryBroll}
                className="w-full py-2 px-3 rounded-md bg-amber-400 hover:bg-amber-300 text-black font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Buka B-Roll Pro Studio</span>
              </button>
            </div>

            {/* Quick Procedural B-Roll */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <label className="text-[11px] font-medium text-zinc-400 block">
                Sisipkan Kartu B-Roll Cepat
              </label>
              <input
                type="text"
                value={brollPrompt}
                onChange={(e) => setBrollPrompt(e.target.value)}
                placeholder="Judul B-Roll..."
                className="w-full bg-[#0f1115] border border-zinc-800 focus:border-cyan-400 px-2.5 py-1.5 rounded-md text-xs text-zinc-200 outline-none"
              />
              <div className="flex gap-1.5">
                <select
                  value={brollCategory}
                  onChange={(e: any) => setBrollCategory(e.target.value)}
                  className="bg-[#0f1115] border border-zinc-800 px-2 py-1.5 rounded-md text-xs text-zinc-300 outline-none"
                >
                  <option value="tech">Tech</option>
                  <option value="city">City</option>
                  <option value="nature">Nature</option>
                  <option value="abstract">Abstract</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddQuickBroll}
                  className="flex-1 py-1.5 px-2.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Di {currentTime.toFixed(1)}s</span>
                </button>
              </div>
            </div>

            {/* Active B-Roll List */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
              <div className="text-[11px] text-zinc-400 font-medium">
                B-Roll di Timeline ({brolls.length})
              </div>
              {brolls.length === 0 ? (
                <div className="text-center py-4 text-[11px] text-zinc-500 border border-dashed border-zinc-800 rounded-md">
                  Belum ada B-Roll. Buka B-Roll Pro di atas.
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
                      ? 'Timeline/VS'
                      : tmpl === 'photo-cutout'
                      ? 'Kolase'
                      : 'Visual';
                  return (
                    <div
                      key={b.id}
                      onClick={() => onSeek(Number((b.startSec + Math.min(0.8, b.duration * 0.4)).toFixed(2)))}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onEditBroll?.(b);
                      }}
                      title="Klik untuk preview · Double-klik atau klik ikon pensil untuk edit teks"
                      className="p-2 rounded-md bg-[#1a1d24] hover:bg-[#222630] border border-zinc-800/80 flex items-center justify-between gap-2 cursor-pointer transition-colors"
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
                            title="Edit teks & isi B-Roll"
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

        {/* TAB 3: TEKS / SUBTITLES */}
        {activeTab === 'text' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-200 block">
                Auto-Caption AI
              </label>
              <input
                type="text"
                value={captionTopic}
                onChange={(e) => setCaptionTopic(e.target.value)}
                placeholder="Topik subtitle..."
                className="w-full bg-[#0f1115] border border-zinc-800 focus:border-cyan-400 px-2.5 py-1.5 rounded-md text-xs text-zinc-200 outline-none"
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleGenerateCaptions}
                  disabled={isGeneratingCaptions}
                  className="flex-1 py-1.5 px-2.5 bg-cyan-400 hover:bg-cyan-300 text-black font-semibold rounded-md text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isGeneratingCaptions ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>Generate AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const newCap: CaptionItem = {
                      id: `cap-${Date.now()}`,
                      text: 'Teks baru di sini',
                      startSec: Math.max(0, currentTime),
                      endSec: Math.min(duration, currentTime + 2.5),
                      style: 'alex-hormozi',
                      color: '#FACC15',
                    };
                    onUpdateCaptions([...captions, newCap]);
                  }}
                  className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Manual</span>
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <div className="text-[11px] text-zinc-400 font-medium">
                Daftar Subtitle ({captions.length})
              </div>
              {captions.map((cap, i) => (
                <div
                  key={cap.id}
                  className="p-2 rounded-md bg-[#1a1d24] border border-zinc-800/80 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <button
                      type="button"
                      onClick={() => onSeek(cap.startSec)}
                      className="font-mono tabular-nums text-cyan-400 hover:underline cursor-pointer"
                    >
                      {cap.startSec.toFixed(1)}s – {cap.endSec.toFixed(1)}s
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCaption(cap.id)}
                      className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={cap.text}
                    onChange={(e) => {
                      const updated = [...captions];
                      updated[i] = { ...updated[i], text: e.target.value };
                      onUpdateCaptions(updated);
                    }}
                    className="w-full bg-[#0f1115] border border-zinc-800 focus:border-cyan-400 px-2 py-1 rounded text-xs text-zinc-100 outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: STORYBOARD SCRIPT AI */}
        {activeTab === 'script' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-200 block">
                Storyboard & Naskah AI
              </label>
              <textarea
                value={storyboardConcept}
                onChange={(e) => setStoryboardConcept(e.target.value)}
                rows={3}
                placeholder="Konsep video..."
                className="w-full bg-[#0f1115] border border-zinc-800 focus:border-cyan-400 px-2.5 py-2 rounded-md text-xs text-zinc-200 outline-none resize-none"
              />
              <button
                type="button"
                onClick={handleGenerateStoryboard}
                disabled={isGeneratingStoryboard}
                className="w-full py-2 bg-cyan-400 hover:bg-cyan-300 text-black font-semibold rounded-md text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isGeneratingStoryboard ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menyusun Naskah...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Buat Storyboard</span>
                  </>
                )}
              </button>
            </div>

            {storyboardScenes.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-zinc-800/80">
                {storyboardScenes.map((sc) => (
                  <div
                    key={sc.scene}
                    className="p-2.5 rounded-md bg-[#1a1d24] border border-zinc-800 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-cyan-300">
                        Scene {sc.scene}: {sc.title}
                      </span>
                      <span className="font-mono text-zinc-500">{sc.cutTiming}</span>
                    </div>
                    <p className="text-zinc-200 text-[11px] leading-relaxed">"{sc.narration}"</p>
                    <p className="text-zinc-400 text-[10px]">B-Roll: {sc.visualBroll}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
