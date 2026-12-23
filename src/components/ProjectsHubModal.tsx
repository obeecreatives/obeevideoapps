import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Plus,
  Search,
  LayoutGrid,
  List,
  Trash2,
  Cloud,
  Copy,
  Pencil,
  RotateCcw,
  Film,
  Upload,
  Check,
  FolderOpen,
  HardDrive,
  AlertTriangle,
  Sparkles,
  FileJson,
} from 'lucide-react';
import { SampleProject } from '../types/editor';
import { SAMPLE_PROJECTS } from '../constants/presets';
import {
  LocalProjectSummary,
  formatBytesShort,
  formatDurationMMSS,
} from '../utils/projectStorage';

interface ProjectsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: LocalProjectSummary[];
  activeLocalProjectId: string | null;
  totalStorageBytes: number;
  cloudUserEmail?: string | null;
  onOpenProject: (projectId: string) => Promise<void> | void;
  onCreateNewProject: (title?: string, template?: SampleProject) => Promise<void> | void;
  onCreateNewProjectFromVideos: (files: File[]) => Promise<void> | void;
  onDuplicateProject: (projectId: string) => Promise<void> | void;
  onRenameProject: (projectId: string, newTitle: string) => Promise<void> | void;
  onMoveToTrash: (projectId: string) => Promise<void> | void;
  onRestoreFromTrash: (projectId: string) => Promise<void> | void;
  onPermanentDelete: (projectId: string) => Promise<void> | void;
  onEmptyTrash: () => Promise<void> | void;
  onOpenCloudModal?: () => void;
  onImportMarketeamJson?: (file: File) => void;
}

function formatRelativeDate(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  try {
    return new Date(timestamp).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return '';
  }
}

export const ProjectsHubModal: React.FC<ProjectsHubModalProps> = ({
  isOpen,
  onClose,
  projects,
  activeLocalProjectId,
  totalStorageBytes,
  cloudUserEmail,
  onOpenProject,
  onCreateNewProject,
  onCreateNewProjectFromVideos,
  onDuplicateProject,
  onRenameProject,
  onMoveToTrash,
  onRestoreFromTrash,
  onPermanentDelete,
  onEmptyTrash,
  onOpenCloudModal,
  onImportMarketeamJson,
}) => {
  const videoUploadInputRef = useRef<HTMLInputElement>(null);
  const marketeamJsonInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showTrash, setShowTrash] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [confirmPermanentId, setConfirmPermanentId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.deletedAt),
    [projects]
  );
  const trashedProjects = useMemo(
    () => projects.filter((p) => Boolean(p.deletedAt)),
    [projects]
  );

  const displayedProjects = useMemo(() => {
    const base = showTrash ? trashedProjects : activeProjects;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) => p.title.toLowerCase().includes(q));
  }, [showTrash, trashedProjects, activeProjects, searchQuery]);

  if (!isOpen) return null;

  const startRename = (proj: LocalProjectSummary, e: React.MouseEvent) => {
    e.stopPropagation();
    setRenamingId(proj.id);
    setRenameText(proj.title);
  };

  const commitRename = async () => {
    if (!renamingId) return;
    const id = renamingId;
    const nextTitle = renameText.trim();
    setRenamingId(null);
    if (nextTitle) {
      await onRenameProject(id, nextTitle);
    }
  };

  const handleUploadNewProjectVideos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    setBusyId('upload-new');
    try {
      await onCreateNewProjectFromVideos(files);
      onClose();
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenCard = async (projectId: string) => {
    if (showTrash || renamingId === projectId) return;
    setBusyId(projectId);
    try {
      await onOpenProject(projectId);
      onClose();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/85 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-6xl h-[88vh] bg-[#0e1015] border border-zinc-800/90 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={videoUploadInputRef}
          type="file"
          accept="video/*"
          multiple
          onChange={handleUploadNewProjectVideos}
          className="hidden"
        />

        {/* Top Bar (CapCut Desktop Projects Hub Style) */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-zinc-800/80 bg-[#12141a] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-400/15 border border-cyan-400/35 flex items-center justify-center text-cyan-400 shrink-0">
              <FolderOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-base tracking-tight text-white">
                  {showTrash ? 'Trash (Sampah)' : 'Projects'}
                </h2>
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 tabular-nums">
                  {showTrash ? trashedProjects.length : activeProjects.length}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 flex items-center gap-1.5 truncate">
                <HardDrive className="w-3 h-3 text-zinc-500 shrink-0" />
                <span>
                  Penyimpanan lokal: <strong className="text-zinc-300 font-mono">{formatBytesShort(totalStorageBytes)}</strong> · Proyek baru otomatis tersimpan terpisah tanpa menimpa proyek lama
                </span>
              </p>
            </div>
          </div>

          {/* Right Toolbar Controls (mirrors CapCut screenshot: Search, Grid/List, Trash, Cloud, Close) */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Search Box */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari proyek..."
                className="w-36 sm:w-48 bg-[#181b22] border border-zinc-800 focus:border-cyan-400/70 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors"
              />
            </div>

            {/* Grid vs List Toggle */}
            <div className="flex items-center bg-[#181b22] border border-zinc-800 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-zinc-700 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Tampilan Grid"
                aria-label="Tampilan Grid"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                  viewMode === 'list'
                    ? 'bg-zinc-700 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Tampilan Daftar"
                aria-label="Tampilan Daftar"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Optional MARKETEAM (.json) Queue Importer */}
            {onImportMarketeamJson && (
              <>
                <input
                  ref={marketeamJsonInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      onImportMarketeamJson(file);
                      onClose();
                    }
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => marketeamJsonInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/40 text-xs font-semibold text-cyan-200 cursor-pointer transition-colors"
                  title="Impor file ekspor MARKETEAM (.json) ke banner penerima"
                >
                  <FileJson className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">Impor MARKETEAM (.json)</span>
                </button>
              </>
            )}

            {/* Trash Toggle Button */}
            <button
              type="button"
              onClick={() => {
                setShowTrash((prev) => !prev);
                setConfirmEmptyTrash(false);
                setConfirmPermanentId(null);
              }}
              className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                showTrash
                  ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                  : 'bg-[#181b22] hover:bg-zinc-800 border-zinc-800 text-zinc-300'
              }`}
              title="Buka folder Trash (Sampah)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Trash</span>
              {trashedProjects.length > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-cyan-400 text-black font-bold tabular-nums">
                  {trashedProjects.length}
                </span>
              )}
            </button>

            {/* Cloud Workspace Shortcut */}
            {onOpenCloudModal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCloudModal();
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#181b22] hover:bg-zinc-800 border border-zinc-800 hover:border-cyan-500/50 text-xs font-medium text-zinc-200 cursor-pointer transition-colors"
                title={
                  cloudUserEmail
                    ? `Terhubung ke Cloud (${cloudUserEmail})`
                    : 'Masuk Google untuk sinkronisasi proyek lintas perangkat'
                }
              >
                <Cloud
                  className={`w-3.5 h-3.5 ${
                    cloudUserEmail ? 'text-cyan-400' : 'text-zinc-400'
                  }`}
                />
                <span className="hidden sm:inline">
                  {cloudUserEmail ? 'Cloud' : 'Sinkron Cloud'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer transition-colors"
              aria-label="Tutup Projects Hub"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action Strip: Create New Project / Upload Video into New Project OR Trash Actions */}
        {!showTrash ? (
          <div className="px-4 sm:px-6 py-3 border-b border-zinc-800/60 bg-[#101218] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={async () => {
                  await onCreateNewProject();
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-bold cursor-pointer transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Proyek Baru</span>
              </button>

              <button
                type="button"
                onClick={() => videoUploadInputRef.current?.click()}
                disabled={busyId === 'upload-new'}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a1d26] hover:bg-[#232734] border border-zinc-700/90 hover:border-cyan-400/60 text-zinc-100 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>
                  {busyId === 'upload-new'
                    ? 'Membuat Proyek...'
                    : 'Buat Proyek Baru dari Video'}
                </span>
              </button>
            </div>

            <div className="text-[11px] text-zinc-400 hidden md:block">
              Klik kartu untuk membuka proyek · Proyek aktif otomatis tersimpan sebelum berpindah
            </div>
          </div>
        ) : (
          <div className="px-4 sm:px-6 py-3 border-b border-rose-900/40 bg-rose-950/20 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2 text-xs text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                Proyek di Trash masih menyimpan video aslinya sampai dihapus permanen. Hapus permanen untuk mengosongkan ruang browser.
              </span>
            </div>

            {trashedProjects.length > 0 && (
              <div className="flex items-center gap-2">
                {confirmEmptyTrash ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmEmptyTrash(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onEmptyTrash();
                        setConfirmEmptyTrash(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Ya, Hapus Semua Permanen
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrash(true)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/50 text-rose-200 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Kosongkan Sampah ({trashedProjects.length})
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Main Scrollable Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6">
          {displayedProjects.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500">
                {showTrash ? <Trash2 className="w-6 h-6" /> : <Film className="w-6 h-6" />}
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-zinc-200">
                  {showTrash
                    ? 'Trash masih kosong'
                    : searchQuery.trim()
                    ? 'Proyek tidak ditemukan'
                    : 'Belum ada proyek tersimpan'}
                </h3>
                <p className="text-xs text-zinc-500 max-w-sm">
                  {showTrash
                    ? 'Proyek yang kamu hapus akan muncul di sini dan masih bisa dipulihkan kapan saja.'
                    : 'Klik "+ Proyek Baru" atau "Buat Proyek Baru dari Video" untuk memulai proyek pertama tanpa menimpa proyek lainnya.'}
                </p>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            /* CapCut Desktop Responsive Thumbnail Grid */
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {displayedProjects.map((proj) => {
                const isActive = !showTrash && proj.id === activeLocalProjectId;
                const isRenaming = renamingId === proj.id;
                const isConfirmDelete = confirmPermanentId === proj.id;

                return (
                  <div
                    key={proj.id}
                    onClick={() => handleOpenCard(proj.id)}
                    className={`group flex flex-col rounded-xl overflow-hidden transition-all ${
                      showTrash ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      isActive
                        ? 'ring-2 ring-cyan-400/90 bg-[#151922]'
                        : 'hover:bg-[#151820] bg-transparent'
                    }`}
                  >
                    {/* Thumbnail Card */}
                    <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#161922] border border-zinc-800/90 group-hover:border-zinc-600 transition-colors">
                      {proj.thumbnailDataUrl ? (
                        <img
                          src={proj.thumbnailDataUrl}
                          alt={proj.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#191d28] via-[#12151e] to-[#0c0e14] flex flex-col items-center justify-center gap-1.5 text-zinc-600">
                          <Film className="w-6 h-6 text-zinc-500/80" />
                          <span className="font-mono text-[10px] text-zinc-500">
                            {proj.aspectRatio} · {proj.clipsCount} klip
                          </span>
                        </div>
                      )}

                      {/* Top-left Active / Aspect Badge */}
                      <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-400 text-black text-[9px] font-bold tracking-wide shadow">
                            AKTIF
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-sm text-zinc-200 font-mono text-[9px]">
                          {proj.aspectRatio}
                        </span>
                      </div>

                      {/* Top-right Cloud Sync Indicator */}
                      {proj.cloudProjectId && (
                        <span
                          className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 backdrop-blur-sm text-cyan-400"
                          title="Tersinkronisasi dengan Cloud Workspace"
                        >
                          <Cloud className="w-3 h-3" />
                        </span>
                      )}

                      {/* Hover Quick Action Bar */}
                      <div
                        className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/90 via-black/65 to-transparent opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center justify-end gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!showTrash ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => startRename(proj, e)}
                              className="p-1.5 rounded-md bg-zinc-900/90 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                              title="Ubah nama proyek"
                              aria-label="Ubah nama proyek"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateProject(proj.id)}
                              className="p-1.5 rounded-md bg-zinc-900/90 hover:bg-cyan-500/30 text-zinc-200 hover:text-cyan-200 cursor-pointer"
                              title="Duplikat proyek (-copy, hemat penyimpanan)"
                              aria-label="Duplikat proyek"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveToTrash(proj.id)}
                              className="p-1.5 rounded-md bg-zinc-900/90 hover:bg-rose-600 text-zinc-200 hover:text-white cursor-pointer"
                              title="Pindahkan ke Trash"
                              aria-label="Pindahkan ke Trash"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        ) : isConfirmDelete ? (
                          <div className="flex items-center gap-1 w-full justify-end">
                            <button
                              type="button"
                              onClick={() => setConfirmPermanentId(null)}
                              className="px-1.5 py-1 rounded bg-zinc-800 text-zinc-200 text-[10px] cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await onPermanentDelete(proj.id);
                                setConfirmPermanentId(null);
                              }}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Hapus
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onRestoreFromTrash(proj.id)}
                              className="flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600/90 hover:bg-emerald-500 text-white text-[10px] font-semibold cursor-pointer"
                              title="Pulihkan proyek dari Trash"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Pulihkan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmPermanentId(proj.id)}
                              className="p-1.5 rounded-md bg-rose-600/85 hover:bg-rose-500 text-white cursor-pointer"
                              title="Hapus permanen"
                              aria-label="Hapus permanen"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* CapCut-Style Card Caption: Title + Size | Duration */}
                    <div className="px-1.5 pt-2 pb-1.5 space-y-0.5">
                      {isRenaming ? (
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={renameText}
                            autoFocus
                            onChange={(e) => setRenameText(e.target.value)}
                            onBlur={commitRename}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename();
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            className="w-full bg-[#1a1e28] border border-cyan-400 rounded px-1.5 py-0.5 text-xs text-white outline-none"
                          />
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={commitRename}
                            className="p-1 rounded bg-cyan-400 text-black cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-zinc-100 truncate" title={proj.title}>
                          {proj.title}
                        </div>
                      )}
                      <div className="flex items-center justify-between text-[11px] text-zinc-400 font-mono tabular-nums">
                        <span>
                          {formatBytesShort(proj.estimatedBytes)} | {formatDurationMMSS(proj.duration)}
                        </span>
                        <span className="font-sans text-[10px] text-zinc-500">
                          {formatRelativeDate(proj.updatedAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Compact List View */
            <div className="space-y-1.5">
              {displayedProjects.map((proj) => {
                const isActive = !showTrash && proj.id === activeLocalProjectId;
                const isRenaming = renamingId === proj.id;
                return (
                  <div
                    key={proj.id}
                    onClick={() => handleOpenCard(proj.id)}
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-colors ${
                      showTrash ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      isActive
                        ? 'bg-cyan-500/10 border-cyan-400/60'
                        : 'bg-[#14171f] hover:bg-[#1a1e28] border-zinc-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-20 h-12 rounded-lg overflow-hidden bg-[#0e1015] border border-zinc-800 shrink-0 flex items-center justify-center">
                        {proj.thumbnailDataUrl ? (
                          <img
                            src={proj.thumbnailDataUrl}
                            alt={proj.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film className="w-4 h-4 text-zinc-600" />
                        )}
                      </div>
                      <div className="min-w-0">
                        {isRenaming ? (
                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              value={renameText}
                              autoFocus
                              onChange={(e) => setRenameText(e.target.value)}
                              onBlur={commitRename}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename();
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              className="bg-[#0f1116] border border-cyan-400 rounded px-2 py-0.5 text-xs text-white outline-none"
                            />
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-zinc-100 truncate">
                              {proj.title}
                            </span>
                            {isActive && (
                              <span className="px-1.5 py-0.5 rounded bg-cyan-400 text-black text-[9px] font-bold">
                                AKTIF
                              </span>
                            )}
                            {proj.cloudProjectId && (
                              <Cloud className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                            )}
                          </div>
                        )}
                        <div className="text-[11px] text-zinc-400 font-mono tabular-nums mt-0.5">
                          {formatBytesShort(proj.estimatedBytes)} | {formatDurationMMSS(proj.duration)} · {proj.aspectRatio} · {formatRelativeDate(proj.updatedAt)}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!showTrash ? (
                        <>
                          <button
                            type="button"
                            onClick={(e) => startRename(proj, e)}
                            className="p-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                            title="Ubah nama"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateProject(proj.id)}
                            className="p-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                            title="Duplikat proyek"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveToTrash(proj.id)}
                            className="p-1.5 rounded-lg bg-zinc-800/80 hover:bg-rose-600 text-zinc-300 hover:text-white cursor-pointer"
                            title="Pindah ke Trash"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onRestoreFromTrash(proj.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            Pulihkan
                          </button>
                          <button
                            type="button"
                            onClick={() => onPermanentDelete(proj.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600/25 hover:bg-rose-600 border border-rose-500/50 text-rose-200 hover:text-white text-xs font-semibold cursor-pointer"
                          >
                            Hapus Permanen
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Starter Templates Strip (Creates a NEW project without overwriting existing ones!) */}
          {!showTrash && (
            <div className="pt-4 border-t border-zinc-800/70 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>Mulai Proyek Baru dari Template (tidak menimpa proyek lama)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {SAMPLE_PROJECTS.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={async () => {
                      await onCreateNewProject(tpl.title, tpl);
                      onClose();
                    }}
                    className="p-2.5 rounded-xl bg-[#14171f] hover:bg-[#1c202c] border border-zinc-800/90 hover:border-cyan-400/50 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-200 truncate">
                        {tpl.title}
                      </div>
                      <div className="text-[10px] text-zinc-500 font-mono">
                        {tpl.aspectRatio} · {formatDurationMMSS(tpl.duration)}
                      </div>
                    </div>
                    <Plus className="w-4 h-4 text-cyan-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
