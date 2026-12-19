import React, { useRef, useState } from 'react';
import {
  Film,
  Download,
  BookOpen,
  Upload,
  Camera,
  Layers,
  X,
  Menu,
  HelpCircle,
  Presentation,
  LayoutPanelTop,
  PanelRight,
  Save,
  Check,
  Loader2,
  FilePlus2,
  Trash2,
  Cloud,
  AlertTriangle,
} from 'lucide-react';
import { AspectRatio, SampleProject } from '../types/editor';
import { SAMPLE_PROJECTS } from '../constants/presets';
import { getWorkspaceStorageSummary } from '../utils/projectStorage';
import { PWAInstallButton } from './PWAInstallButton';

export type WorkspaceLayoutMode = 'default' | 'vertical';

interface HeaderProps {
  currentProject: SampleProject;
  aspectRatio: AspectRatio;
  workspaceLayout: WorkspaceLayoutMode;
  onChangeWorkspaceLayout: (mode: WorkspaceLayoutMode) => void;
  onSelectProject: (proj: SampleProject) => void;
  onSelectAspectRatio: (ratio: AspectRatio) => void;
  onUploadCustomVideo?: (file: File) => void;
  onUploadCustomVideos: (files: File[]) => void;
  videoClipsCount?: number;
  hasActiveExplainer?: boolean;
  saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  lastSavedLabel?: string;
  onManualSave?: () => void;
  onResetNewProject?: () => Promise<void> | void;
  onOpenExplainer: () => void;
  onOpenDocumentaryBroll: () => void;
  onOpenRecorder: () => void;
  onOpenExport: () => void;
  onOpenArchitecture: () => void;
  onOpenGuide: () => void;
  cloudUser?: { displayName: string | null; email: string | null; photoURL: string | null } | null;
  cloudSyncStatus?: 'idle' | 'syncing' | 'synced' | 'conflict' | 'error';
  activeCloudProjectTitle?: string | null;
  onOpenCloudProjects?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentProject,
  aspectRatio,
  workspaceLayout,
  onChangeWorkspaceLayout,
  onSelectProject,
  onSelectAspectRatio,
  onUploadCustomVideo,
  onUploadCustomVideos,
  videoClipsCount = 1,
  hasActiveExplainer = false,
  saveStatus = 'idle',
  lastSavedLabel = '',
  onManualSave,
  onResetNewProject,
  onOpenExplainer,
  onOpenDocumentaryBroll,
  onOpenRecorder,
  onOpenExport,
  onOpenArchitecture,
  onOpenGuide,
  cloudUser = null,
  cloudSyncStatus = 'idle',
  activeCloudProjectTitle = null,
  onOpenCloudProjects,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{ totalBytes: number; mediaCount: number }>({
    totalBytes: 0,
    mediaCount: 0,
  });

  const openResetDialog = async () => {
    setIsMobileMenuOpen(false);
    setShowResetModal(true);
    const summary = await getWorkspaceStorageSummary();
    setStorageInfo(summary);
  };

  const handleConfirmReset = async () => {
    if (!onResetNewProject || isResetting) return;
    setIsResetting(true);
    try {
      await onResetNewProject();
      setShowResetModal(false);
    } finally {
      setIsResetting(false);
    }
  };

  const formatMb = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      if (onUploadCustomVideos) {
        onUploadCustomVideos(files);
      } else if (onUploadCustomVideo) {
        onUploadCustomVideo(files[0]);
      }
      setIsMobileMenuOpen(false);
      e.target.value = '';
    }
  };

  return (
    <>
      <header className="w-full h-11 bg-[#0e0f12] border-b border-zinc-800/70 px-3 sm:px-3.5 flex items-center justify-between gap-3 text-zinc-100 select-none shrink-0 z-40">
        {/* Zone 1: Brand Wordmark + Project Switcher */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-cyan-400 flex items-center justify-center text-black shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm tracking-tight text-white whitespace-nowrap shrink-0">
              obeeMotion
            </span>
          </div>

          <span className="hidden md:inline text-zinc-700 select-none">/</span>

          <select
            value={currentProject.id}
            onChange={(e) => {
              const p = SAMPLE_PROJECTS.find((item) => item.id === e.target.value);
              if (p) onSelectProject(p);
            }}
            aria-label="Pilih Proyek"
            className="hidden md:block bg-[#181a1f] hover:bg-[#22252c] border border-zinc-800 text-zinc-200 text-xs rounded-md px-2.5 py-1 outline-none cursor-pointer truncate max-w-[200px]"
          >
            {!SAMPLE_PROJECTS.some((p) => p.id === currentProject.id) && (
              <option value={currentProject.id} className="bg-zinc-900">
                {currentProject.title}
              </option>
            )}
            {SAMPLE_PROJECTS.map((p) => (
              <option key={p.id} value={p.id} className="bg-zinc-900">
                {p.title}
              </option>
            ))}
          </select>
        </div>

        {/* Hidden file input for mobile menu */}
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Zone 2: CapCut-style Workspace Layout Switcher + Quick Tools */}
        <div className="hidden lg:flex items-center gap-4 min-w-0">
          {/* Default vs Vertical Layout Toggle (CapCut style) */}
          <div
            className="flex items-center bg-[#181a1f] border border-zinc-800/90 rounded-lg p-0.5 gap-0.5 shrink-0"
            role="group"
            aria-label="Tata Letak Workspace"
          >
            <button
              type="button"
              onClick={() => onChangeWorkspaceLayout('default')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                workspaceLayout === 'default'
                  ? 'bg-zinc-700/90 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Tata Letak Default (3 panel atas + timeline penuh di bawah)"
            >
              <LayoutPanelTop className="w-3.5 h-3.5 text-cyan-400" />
              <span>Default</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeWorkspaceLayout('vertical')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                workspaceLayout === 'vertical'
                  ? 'bg-zinc-700/90 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Tata Letak Vertikal (Pemutar tinggi penuh di sisi kanan — ideal untuk 9:16 Reels/TikTok)"
            >
              <PanelRight className="w-3.5 h-3.5 text-cyan-400" />
              <span>Vertikal</span>
            </button>
          </div>

          <nav className="flex items-center gap-4 text-xs font-medium text-zinc-400">
            <button
              type="button"
              onClick={onOpenExplainer}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hasActiveExplainer ? 'text-cyan-400' : ''
              }`}
            >
              {hasActiveExplainer ? 'Edit Explainer' : 'Buat dari Prompt'}
            </button>
            <button
              type="button"
              onClick={onOpenDocumentaryBroll}
              className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              B-Roll Pro
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Panduan
            </button>
            <button
              type="button"
              onClick={onOpenArchitecture}
              className="hidden xl:inline-block hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Arsitektur
            </button>
          </nav>
        </div>

        {/* Zone 3: Mobile Aspect Ratio + Primary Export CTA (Always visible, never clipped) */}
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={aspectRatio}
            onChange={(e) => onSelectAspectRatio(e.target.value as AspectRatio)}
            aria-label="Rasio Video"
            className="lg:hidden bg-[#1c1f26] border border-zinc-800 rounded-md px-2 py-1 text-cyan-400 font-semibold outline-none cursor-pointer text-xs"
          >
            <option value="16:9" className="bg-zinc-900 text-zinc-100">16:9</option>
            <option value="9:16" className="bg-zinc-900 text-zinc-100">9:16</option>
            <option value="1:1" className="bg-zinc-900 text-zinc-100">1:1</option>
            <option value="4:5" className="bg-zinc-900 text-zinc-100">4:5</option>
          </select>

          <PWAInstallButton variant="header" />

          {onOpenCloudProjects && (
            <button
              type="button"
              onClick={onOpenCloudProjects}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                cloudSyncStatus === 'conflict'
                  ? 'bg-amber-950/50 hover:bg-amber-950/80 border-amber-500/60 text-amber-200'
                  : cloudUser
                  ? 'bg-[#181a1f] hover:bg-[#242832] border-cyan-500/40 text-zinc-100'
                  : 'bg-[#181a1f] hover:bg-[#242832] border-zinc-800 text-zinc-300 hover:text-white'
              }`}
              title={
                cloudUser
                  ? cloudSyncStatus === 'conflict'
                    ? `Konflik versi cloud terdeteksi · Klik untuk memilih versi terbaru`
                    : activeCloudProjectTitle
                    ? `Akun ${cloudUser.email} · Proyek Cloud: ${activeCloudProjectTitle}`
                    : `Akun ${cloudUser.email} · Klik untuk kelola Proyek Cloud`
                  : 'Masuk dengan Google untuk sinkronisasi proyek lintas perangkat'
              }
            >
              {cloudUser?.photoURL ? (
                <img
                  src={cloudUser.photoURL}
                  alt={cloudUser.displayName || 'Akun'}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 rounded-full object-cover shrink-0 border border-zinc-600"
                />
              ) : cloudSyncStatus === 'syncing' ? (
                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
              ) : cloudSyncStatus === 'conflict' ? (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : (
                <Cloud
                  className={`w-3.5 h-3.5 shrink-0 ${
                    cloudUser ? 'text-cyan-400' : 'text-zinc-400'
                  }`}
                />
              )}
              <span className="hidden sm:inline">
                {cloudSyncStatus === 'conflict'
                  ? 'Konflik'
                  : cloudUser
                  ? activeCloudProjectTitle
                    ? 'Cloud ✓'
                    : 'Cloud'
                  : 'Masuk'}
              </span>
            </button>
          )}

          {onResetNewProject && (
            <button
              type="button"
              onClick={openResetDialog}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#181a1f] hover:bg-[#242832] border border-zinc-800 text-zinc-300 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Mulai proyek baru & bersihkan cache penyimpanan lokal browser"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-zinc-400" />
              <span className="hidden xl:inline">Baru</span>
            </button>
          )}

          {onManualSave && (
            <button
              type="button"
              onClick={onManualSave}
              disabled={saveStatus === 'saving'}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#181a1f] hover:bg-[#242832] border border-zinc-700/80 text-zinc-200 hover:text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-70"
              title={
                lastSavedLabel
                  ? `Auto-save aktif · Tersimpan pukul ${lastSavedLabel} · Klik atau tekan Ctrl+S untuk simpan sekarang`
                  : 'Simpan proyek & footage lokal ke browser (Ctrl+S)'
              }
            >
              {saveStatus === 'saving' ? (
                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
              ) : saveStatus === 'saved' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Save className="w-3.5 h-3.5 text-cyan-400" />
              )}
              <span>{saveStatus === 'saving' ? 'Menyimpan...' : 'Simpan'}</span>
              {saveStatus === 'saved' && lastSavedLabel && (
                <span className="hidden xl:inline text-[10px] font-mono tabular-nums text-zinc-400">
                  {lastSavedLabel}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenExport}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsMobileMenuOpen((prev) => !prev);
            }}
            className={`lg:hidden p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
              isMobileMenuOpen
                ? 'bg-cyan-500/20 text-cyan-400 border-cyan-500/50'
                : 'bg-[#1c1f26] hover:bg-zinc-800 border-zinc-800 text-zinc-300 hover:text-white'
            }`}
            title="Menu Proyek & Alat"
            aria-label="Buka Menu"
          >
            {isMobileMenuOpen ? <X className="w-4 h-4 text-cyan-400" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer / Action Sheet Modal */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsMobileMenuOpen(false);
            }
          }}
        >
          <div
            className="w-full sm:max-w-md bg-zinc-900 border border-zinc-800 rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl space-y-4 z-50 max-h-[85vh] overflow-y-auto mb-0 sm:my-auto text-zinc-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-400">
                  <Film className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-zinc-100">Menu Proyek & Alat</h4>
                  <p className="text-[11px] text-zinc-400">obeeMotion Studio</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                aria-label="Tutup Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400 font-medium">Pilih Template Proyek:</label>
              <select
                value={currentProject.id}
                onChange={(e) => {
                  const p = SAMPLE_PROJECTS.find((item) => item.id === e.target.value);
                  if (p) onSelectProject(p);
                  setIsMobileMenuOpen(false);
                }}
                className="w-full bg-zinc-950 border border-zinc-800 text-zinc-200 text-xs rounded-xl p-3 outline-none cursor-pointer"
              >
                {!SAMPLE_PROJECTS.some((p) => p.id === currentProject.id) && (
                  <option value={currentProject.id}>
                    {currentProject.title} ({currentProject.category})
                  </option>
                )}
                {SAMPLE_PROJECTS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.category})
                  </option>
                ))}
              </select>
            </div>

            {videoClipsCount > 1 && (
              <div className="p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-800/40 text-xs flex items-center justify-between text-cyan-300">
                <span>Rangkaian aktif</span>
                <span className="font-bold font-mono text-cyan-200">
                  {videoClipsCount} klip tersambung
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenExplainer();
                }}
                className="col-span-2 flex items-center gap-2.5 p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-cyan-500/40 text-xs text-cyan-200 font-semibold transition-colors cursor-pointer"
              >
                <Presentation className="w-5 h-5 text-cyan-400 shrink-0" />
                <div className="text-left flex-1">
                  <div>{hasActiveExplainer ? 'Edit AI Motion Explainer' : 'Buat Video dari Prompt (AI)'}</div>
                  <div className="text-[10px] text-zinc-400 font-normal">
                    Animasi infografis + suara narator AI bahasa Indonesia
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenDocumentaryBroll();
                }}
                className="col-span-2 flex items-center gap-2.5 p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-amber-500/40 text-xs text-amber-200 font-semibold transition-colors cursor-pointer"
              >
                <Layers className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="text-left flex-1">
                  <div>B-Roll Studio (Gaya Raymond Chin)</div>
                  <div className="text-[10px] text-zinc-400 font-normal">
                    Kliping koran ber-stabilo, grafik bisnis, counter & kolase foto
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="flex items-center gap-2 p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 font-semibold transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-cyan-400 shrink-0" />
                <div className="text-left">
                  <div>Unggah Video</div>
                  <div className="text-[10px] text-zinc-400 font-normal">Bisa pilih banyak</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenRecorder();
                }}
                className="flex items-center gap-2 p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 font-semibold transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4 text-rose-400 shrink-0" />
                <div className="text-left">
                  <div>Rekam Kamera</div>
                  <div className="text-[10px] text-zinc-400 font-normal">Webcam & Mic</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenGuide();
                }}
                className="flex items-center gap-2 p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 font-semibold transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="text-left">
                  <div>Panduan</div>
                  <div className="text-[10px] text-zinc-400 font-normal">Panduan Tim</div>
                </div>
              </button>

              {onOpenCloudProjects && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenCloudProjects();
                  }}
                  className="col-span-2 flex items-center gap-2.5 p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-cyan-500/35 text-xs text-cyan-200 font-semibold transition-colors cursor-pointer"
                >
                  <Cloud className="w-5 h-5 text-cyan-400 shrink-0" />
                  <div className="text-left flex-1 min-w-0">
                    <div className="truncate">
                      {cloudUser
                        ? `Proyek Cloud (${cloudUser.displayName || cloudUser.email})`
                        : 'Masuk Google & Sinkronisasi Cloud'}
                    </div>
                    <div className="text-[10px] text-zinc-400 font-normal truncate">
                      {activeCloudProjectTitle
                        ? `Terhubung: ${activeCloudProjectTitle}`
                        : 'Simpan & buka proyek terpisah di perangkat mana saja'}
                    </div>
                  </div>
                </button>
              )}

              <PWAInstallButton
                variant="drawer"
                onAction={() => setIsMobileMenuOpen(false)}
              />
            </div>

            <div className="pt-1 space-y-2">
              {onResetNewProject && (
                <button
                  type="button"
                  onClick={openResetDialog}
                  className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl bg-rose-950/30 hover:bg-rose-950/50 border border-rose-800/40 text-xs text-rose-300 font-semibold transition-colors cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Proyek Baru & Bersihkan Cache Lokal</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenArchitecture();
                }}
                className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                <span>Lihat Blueprint Arsitektur Sistem</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Project & Clear Local Cache Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isResetting) setShowResetModal(false);
          }}
        >
          <div
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-2xl relative text-zinc-100 space-y-4 z-50"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/30">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-zinc-100">Proyek Baru & Bersihkan Cache</h4>
                  <p className="text-[11px] text-zinc-400">Mulai ruang kerja bersih dari awal</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setShowResetModal(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs">
              <span className="text-zinc-400">Penyimpanan lokal browser</span>
              <span className="font-mono tabular-nums font-semibold text-cyan-300">
                {storageInfo.mediaCount} file · {formatMb(storageInfo.totalBytes)}
              </span>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              Tindakan ini akan menghapus seluruh timeline, subtitle, B-Roll, musik BGM, serta file video yang tersimpan di cache browser agar ruang penyimpanan perangkat tetap lega.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setShowResetModal(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={handleConfirmReset}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isResetting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Membersihkan...</span>
                  </>
                ) : (
                  <>
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Mulai Proyek Baru</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

