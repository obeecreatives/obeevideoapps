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
  FolderOpen,
  FileJson,
} from 'lucide-react';
import { AspectRatio, SampleProject } from '../types/editor';
import { SAMPLE_PROJECTS } from '../constants/presets';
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
  onCreateNewProject?: () => Promise<void> | void;
  onOpenProjectsHub?: () => void;
  localProjectsCount?: number;
  trashedProjectsCount?: number;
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
  onImportMarketeamJson?: (file: File) => void;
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
  onCreateNewProject,
  onOpenProjectsHub,
  localProjectsCount = 1,
  trashedProjectsCount = 0,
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
  onImportMarketeamJson,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const marketeamInputRef = useRef<HTMLInputElement>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  const handleSafeCreateNew = async () => {
    if (!onCreateNewProject || isCreatingNew) return;
    setIsCreatingNew(true);
    setIsMobileMenuOpen(false);
    try {
      await onCreateNewProject();
    } finally {
      setIsCreatingNew(false);
    }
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
      <header className="w-full h-11 bg-[#0e0f12] border-b border-zinc-800/70 px-2 sm:px-3.5 flex items-center justify-between gap-1.5 sm:gap-3 text-zinc-100 select-none shrink-0 z-40 overflow-hidden">
        {/* Zone 1: Brand Wordmark + Project Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1 overflow-hidden">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-cyan-400 flex items-center justify-center text-black shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <span className="hidden sm:inline font-bold text-sm tracking-tight text-white whitespace-nowrap shrink-0">
              obeeMotion
            </span>
          </div>

          <span className="hidden sm:inline text-zinc-700 select-none">/</span>

          {onOpenProjectsHub ? (
            <button
              type="button"
              onClick={onOpenProjectsHub}
              className="flex items-center gap-1.5 bg-[#181a1f] hover:bg-[#222630] border border-zinc-800 hover:border-cyan-500/50 text-zinc-200 hover:text-white text-xs rounded-md px-2 sm:px-2.5 py-1 cursor-pointer transition-colors min-w-0 max-w-full sm:max-w-[230px]"
              title="Buka Galeri Proyek (Projects Hub) · Kelola semua proyek tanpa saling menimpa"
            >
              <FolderOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate font-medium">{currentProject.title}</span>
              <span className="hidden sm:inline-flex items-center justify-center font-mono text-[10px] px-1.5 py-0.2 rounded bg-zinc-800 text-cyan-300 tabular-nums shrink-0">
                {Math.max(1, localProjectsCount)}
              </span>
            </button>
          ) : (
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
          )}
        </div>

        {/* Hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={marketeamInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file && onImportMarketeamJson) {
              setIsMobileMenuOpen(false);
              onImportMarketeamJson(file);
            }
          }}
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
            {onImportMarketeamJson && (
              <button
                type="button"
                onClick={() => marketeamInputRef.current?.click()}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/35 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Impor file antrean naskah MARKETEAM (.json) tanpa menimpa proyek aktif"
              >
                <FileJson className="w-3 h-3 shrink-0" />
                <span>MARKETEAM (.json)</span>
              </button>
            )}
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

        {/* Zone 3: Tablet Aspect Ratio + Primary Export CTA (Always visible, never clipped) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <select
            value={aspectRatio}
            onChange={(e) => onSelectAspectRatio(e.target.value as AspectRatio)}
            aria-label="Rasio Video"
            className="hidden sm:block lg:hidden bg-[#1c1f26] border border-zinc-800 rounded-md px-2 py-1 text-cyan-400 font-semibold outline-none cursor-pointer text-xs"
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
              className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

          {onCreateNewProject && (
            <button
              type="button"
              onClick={handleSafeCreateNew}
              disabled={isCreatingNew}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#181a1f] hover:bg-[#242832] border border-zinc-800 hover:border-cyan-500/40 text-zinc-200 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              title="Buat proyek baru tanpa menimpa proyek sebelumnya (proyek aktif otomatis tersimpan)"
            >
              {isCreatingNew ? (
                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
              ) : (
                <FilePlus2 className="w-3.5 h-3.5 text-cyan-400" />
              )}
              <span className="hidden xl:inline">Baru</span>
            </button>
          )}

          {onManualSave && (
            <button
              type="button"
              onClick={onManualSave}
              disabled={saveStatus === 'saving'}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md bg-[#181a1f] hover:bg-[#242832] border border-zinc-700/80 text-zinc-200 hover:text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-70"
              aria-label="Simpan proyek"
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
              <span className="hidden sm:inline">{saveStatus === 'saving' ? 'Menyimpan...' : 'Simpan'}</span>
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
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-md bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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

              {onImportMarketeamJson && (
                <button
                  type="button"
                  onClick={() => marketeamInputRef.current?.click()}
                  className="col-span-2 flex items-center gap-2.5 p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-cyan-500/40 text-xs text-cyan-200 font-semibold transition-colors cursor-pointer"
                >
                  <FileJson className="w-5 h-5 text-cyan-400 shrink-0" />
                  <div className="text-left flex-1">
                    <div>Impor MARKETEAM (.json)</div>
                    <div className="text-[10px] text-zinc-400 font-normal">
                      Muat paket naskah &amp; antrean konten dari MARKETEAM
                    </div>
                  </div>
                </button>
              )}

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
              {onOpenProjectsHub && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenProjectsHub();
                  }}
                  className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-xs text-cyan-200 font-semibold transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-cyan-400" />
                    <span>Semua Proyek (Projects Hub)</span>
                  </span>
                  <span className="font-mono text-[10px] text-cyan-300">
                    {Math.max(1, localProjectsCount)} aktif
                    {trashedProjectsCount > 0 ? ` · ${trashedProjectsCount} trash` : ''}
                  </span>
                </button>
              )}
              {onCreateNewProject && (
                <button
                  type="button"
                  onClick={handleSafeCreateNew}
                  disabled={isCreatingNew}
                  className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-100 font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Buat Proyek Baru (Tanpa Menimpa)</span>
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
    </>
  );
};

