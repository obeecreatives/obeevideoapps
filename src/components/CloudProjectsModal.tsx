import React, { useState, useEffect } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  X,
  Plus,
  CopyPlus,
  FolderOpen,
  Trash2,
  Pencil,
  Check,
  Loader2,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  Laptop,
  Film,
  Subtitles,
  Layers,
  HardDrive,
  Copy,
  ExternalLink,
} from 'lucide-react';
import type { CloudProjectRecord } from '../services/cloudProjects';
import { MAX_TITLE_LENGTH } from '../services/cloudProjects';
import type { ParsedAuthError } from '../firebase';

export interface CloudConflictInfo {
  projectId: string;
  remoteVersion: number;
  remoteDevice: string;
  remoteUpdatedAtMs: number;
}

interface CloudProjectsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  authReady: boolean;
  currentProjectTitle: string;
  activeCloudProjectId: string | null;
  activeCloudProjectVersion: number;
  cloudProjects: CloudProjectRecord[];
  isLoadingProjects: boolean;
  isSyncing: boolean;
  cloudError: string | null;
  authErrorDetail?: ParsedAuthError | null;
  conflictInfo: CloudConflictInfo | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefreshProjects: () => Promise<void>;
  onSaveCurrentToCloud: (title: string, asNewCopy?: boolean, forceOverwrite?: boolean) => Promise<void>;
  onOpenCloudProject: (projectId: string) => Promise<void>;
  onRenameCloudProject: (projectId: string, newTitle: string) => Promise<void>;
  onDeleteCloudProject: (projectId: string) => Promise<void>;
  onResolveConflictLoadRemote: () => Promise<void>;
  onResolveConflictSaveAsCopy: () => Promise<void>;
  onResolveConflictOverwrite: () => Promise<void>;
}

function formatDateTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const CloudProjectsModal: React.FC<CloudProjectsModalProps> = ({
  isOpen,
  onClose,
  user,
  authReady,
  currentProjectTitle,
  activeCloudProjectId,
  activeCloudProjectVersion,
  cloudProjects,
  isLoadingProjects,
  isSyncing,
  cloudError,
  authErrorDetail = null,
  conflictInfo,
  onSignIn,
  onSignOut,
  onRefreshProjects,
  onSaveCurrentToCloud,
  onOpenCloudProject,
  onRenameCloudProject,
  onDeleteCloudProject,
  onResolveConflictLoadRemote,
  onResolveConflictSaveAsCopy,
  onResolveConflictOverwrite,
}) => {
  const [titleInput, setTitleInput] = useState(currentProjectTitle);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTitleInput(currentProjectTitle);
      setRenamingId(null);
      setConfirmDeleteId(null);
      setCopiedDomain(false);
    }
  }, [isOpen, currentProjectTitle]);

  if (!isOpen) return null;

  const activeCloudProject = activeCloudProjectId
    ? cloudProjects.find((p) => p.id === activeCloudProjectId) || null
    : null;

  const handleGoogleLogin = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleCopyDomain = async (domain: string) => {
    try {
      await navigator.clipboard.writeText(domain);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOpen = async (projectId: string) => {
    setOpeningId(projectId);
    try {
      await onOpenCloudProject(projectId);
      onClose();
    } finally {
      setOpeningId(null);
    }
  };

  const handleConfirmRename = async (projectId: string) => {
    const clean = renameDraft.trim().slice(0, MAX_TITLE_LENGTH);
    if (!clean) return;
    await onRenameCloudProject(projectId, clean);
    setRenamingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSyncing) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl bg-[#14161b] border border-zinc-800 rounded-2xl shadow-2xl text-zinc-100 flex flex-col max-h-[88vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Cloud Workspace & Daftar Proyek
              </h3>
              <p className="text-[11px] text-zinc-400 truncate">
                Sinkronisasi lintas perangkat per akun Google · Setiap anggota tim terisolasi aman
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Tutup Cloud Workspace"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!authReady ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-zinc-400 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              <span>Memeriksa sesi akun Google...</span>
            </div>
          ) : !user ? (
            /* Signed-out state */
            <div className="py-6 px-4 rounded-2xl bg-[#0e1014] border border-zinc-800/90 text-center space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h4 className="text-base font-bold text-white">
                  Masuk dengan Akun Google untuk Sinkronisasi Cloud
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Setiap anggota tim login menggunakan akun Google masing-masing sehingga daftar proyek tidak akan saling bertabrakan. Edit di laptop, lanjutkan di perangkat lain kapan saja.
                </p>
              </div>

              <div className="grid sm:grid-cols-3 gap-2.5 text-left max-w-lg mx-auto">
                <div className="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800">
                  <div className="text-[11px] font-semibold text-cyan-300">Akun Terisolasi</div>
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Proyek kamu hanya bisa diakses oleh akun kamu sendiri.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800">
                  <div className="text-[11px] font-semibold text-emerald-300">Multi-Proyek</div>
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Simpan banyak proyek terpisah & berpindah dengan 1 klik.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800">
                  <div className="text-[11px] font-semibold text-amber-300">Anti-Timpa</div>
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Deteksi konflik versi otomatis jika dibuka di 2 perangkat.
                  </p>
                </div>
              </div>

              {cloudError && (
                <div className="max-w-lg mx-auto p-3.5 rounded-xl bg-rose-950/40 border border-rose-800/50 text-xs text-rose-200 text-left space-y-2.5">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-semibold text-rose-100">{cloudError}</div>
                      {authErrorDetail?.code && (
                        <div className="text-[10px] font-mono text-rose-300/80">
                          Kode: {authErrorDetail.code}
                        </div>
                      )}
                    </div>
                  </div>

                  {authErrorDetail?.unauthorizedDomain && (
                    <div className="p-2.5 rounded-lg bg-zinc-950/80 border border-zinc-800 space-y-2">
                      <div className="text-[11px] text-zinc-300">
                        Salin domain di bawah lalu tambahkan ke{' '}
                        <span className="font-semibold text-white">
                          Firebase Console → Authentication → Settings → Authorized domains
                        </span>
                        :
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-2.5 py-1.5 rounded bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-cyan-300 truncate">
                          {authErrorDetail.unauthorizedDomain}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopyDomain(authErrorDetail.unauthorizedDomain!)}
                          className="px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedDomain ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                      </div>
                      {authErrorDetail.consoleAuthSettingsUrl && (
                        <a
                          href={authErrorDetail.consoleAuthSettingsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400 hover:text-cyan-300"
                        >
                          <span>Buka Pengaturan Authorized Domains di Firebase Console</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={isSigningIn}
                onClick={handleGoogleLogin}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSigningIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menghubungkan ke Google...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Masuk dengan Google</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            /* Signed-in workspace */
            <>
              {/* Account Bar */}
              <div className="p-3.5 rounded-xl bg-[#0e1014] border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Akun Google'}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full border border-zinc-700 object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 font-bold text-sm shrink-0">
                      {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                      <span>{user.displayName || 'Kreator obeeMotion'}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                        <ShieldCheck className="w-3 h-3" />
                        Ruang Kerja Pribadi
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">{user.email}</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>

              {/* Optimistic Concurrency Conflict Banner */}
              {conflictInfo && (
                <div className="p-4 rounded-xl bg-amber-950/35 border border-amber-500/50 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1">
                      <div className="font-bold text-amber-200">
                        Perubahan Lebih Baru Terdeteksi di Perangkat Lain (v{conflictInfo.remoteVersion})
                      </div>
                      <p className="text-amber-100/80 leading-relaxed">
                        Proyek ini baru saja disimpan oleh <span className="font-semibold">{conflictInfo.remoteDevice}</span> pada {formatDateTime(conflictInfo.remoteUpdatedAtMs)}. Untuk mencegah hasil edit saling menimpa, pilih tindakan di bawah:
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={onResolveConflictLoadRemote}
                      className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      Muat Versi Terbaru dari Cloud
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={onResolveConflictSaveAsCopy}
                      className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      Simpan sebagai Proyek Baru
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={onResolveConflictOverwrite}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      Timpa dengan Versi Ini
                    </button>
                  </div>
                </div>
              )}

              {cloudError && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/50 text-xs text-rose-200 flex items-center gap-2">
                  <CloudOff className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{cloudError}</span>
                </div>
              )}

              {/* Active Workspace Save Card */}
              <div className="p-4 rounded-xl bg-[#0e1014] border border-cyan-500/25 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white">
                    {activeCloudProject
                      ? `Terhubung ke Proyek Cloud (v${activeCloudProjectVersion})`
                      : 'Simpan Workspace Saat Ini ke Cloud'}
                  </div>
                  {activeCloudProject && (
                    <span className="text-[10px] font-mono text-emerald-400">
                      Auto-sync aktif
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={titleInput}
                    maxLength={MAX_TITLE_LENGTH}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder="Nama proyek (mis. Konten Reels Produk A)"
                    className="flex-1 bg-zinc-950 border border-zinc-800 focus:border-cyan-500/60 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                  <button
                    type="button"
                    disabled={isSyncing || !titleInput.trim()}
                    onClick={() => onSaveCurrentToCloud(titleInput.trim(), false, false)}
                    className="px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    {isSyncing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : activeCloudProject ? (
                      <Cloud className="w-3.5 h-3.5" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {activeCloudProject ? 'Simpan & Sinkronkan' : 'Simpan ke Cloud'}
                    </span>
                  </button>
                  {activeCloudProject && (
                    <button
                      type="button"
                      disabled={isSyncing || !titleInput.trim()}
                      onClick={() =>
                        onSaveCurrentToCloud(
                          `${titleInput.trim().slice(0, MAX_TITLE_LENGTH - 10)} (Salinan)`,
                          true,
                          false
                        )
                      }
                      title="Buat salinan proyek cloud terpisah agar tidak mengubah proyek sebelumnya"
                      className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      <CopyPlus className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Salinan Baru</span>
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Susunan timeline, pemotongan klip, transisi, subtitle, B-Roll dokumenter, dan pengaturan warna tersinkronisasi otomatis. File video mentah lokal tetap tersimpan di perangkat ini (bisa diimpor ulang jika dibuka di perangkat baru).
                </p>
              </div>

              {/* Saved Cloud Projects List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-zinc-200">
                    Daftar Proyek Cloud Saya ({cloudProjects.length})
                  </h4>
                  <button
                    type="button"
                    disabled={isLoadingProjects}
                    onClick={onRefreshProjects}
                    className="text-[11px] text-zinc-400 hover:text-cyan-300 flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingProjects ? 'animate-spin' : ''}`} />
                    <span>Muat Ulang</span>
                  </button>
                </div>

                {isLoadingProjects && cloudProjects.length === 0 ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                    <span>Mengambil daftar proyek dari cloud...</span>
                  </div>
                ) : cloudProjects.length === 0 ? (
                  <div className="py-8 px-4 rounded-xl bg-[#0e1014] border border-dashed border-zinc-800 text-center space-y-1">
                    <div className="text-xs font-semibold text-zinc-300">
                      Belum ada proyek tersimpan di cloud
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      Klik tombol &ldquo;Simpan ke Cloud&rdquo; di atas untuk mulai menyinkronkan proyek pertamamu.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {cloudProjects.map((proj) => {
                      const isActive = proj.id === activeCloudProjectId;
                      const isRenaming = renamingId === proj.id;
                      const isConfirmingDelete = confirmDeleteId === proj.id;
                      const isOpening = openingId === proj.id;

                      return (
                        <div
                          key={proj.id}
                          className={`p-3.5 rounded-xl border transition-colors ${
                            isActive
                              ? 'bg-cyan-950/20 border-cyan-500/45'
                              : 'bg-[#0e1014] border-zinc-800 hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1.5">
                              {isRenaming ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={renameDraft}
                                    maxLength={MAX_TITLE_LENGTH}
                                    onChange={(e) => setRenameDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleConfirmRename(proj.id);
                                      if (e.key === 'Escape') setRenamingId(null);
                                    }}
                                    autoFocus
                                    className="flex-1 bg-zinc-950 border border-cyan-500/60 rounded-md px-2.5 py-1 text-xs text-white outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmRename(proj.id)}
                                    className="p-1.5 rounded-md bg-cyan-400 text-black hover:bg-cyan-300 cursor-pointer"
                                    title="Simpan Nama"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRenamingId(null)}
                                    className="p-1.5 rounded-md bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
                                    title="Batal"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-white truncate max-w-[260px]">
                                    {proj.title}
                                  </span>
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-cyan-300">
                                    {proj.aspectRatio}
                                  </span>
                                  <span className="text-[10px] font-mono text-zinc-500">
                                    v{proj.version}
                                  </span>
                                  {isActive && (
                                    <span className="text-[10px] font-semibold text-emerald-400">
                                      ● Sedang Dibuka
                                    </span>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                                <span className="inline-flex items-center gap-1">
                                  <Film className="w-3 h-3 text-zinc-500" />
                                  {proj.clipsCount} klip · {formatSec(proj.duration)}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Subtitles className="w-3 h-3 text-zinc-500" />
                                  {proj.captionsCount} teks
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Layers className="w-3 h-3 text-zinc-500" />
                                  {proj.brollsCount} B-Roll
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Laptop className="w-3 h-3 text-zinc-500" />
                                  {proj.lastEditedByDevice} · {formatDateTime(proj.updatedAtMs)}
                                </span>
                              </div>

                              {proj.hasLocalMedia && (
                                <div className="inline-flex items-center gap-1 text-[10px] text-amber-300/80">
                                  <HardDrive className="w-3 h-3 shrink-0" />
                                  <span>
                                    Memakai footage lokal (jika dibuka di perangkat baru, impor ulang file video sumbernya)
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isConfirmingDelete ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteCloudProject(proj.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] font-medium cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={isOpening || isSyncing}
                                    onClick={() => handleOpen(proj.id)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                                      isActive
                                        ? 'bg-zinc-800 hover:bg-zinc-700 text-cyan-300'
                                        : 'bg-cyan-400 hover:bg-cyan-300 text-black'
                                    }`}
                                  >
                                    {isOpening ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <FolderOpen className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isActive ? 'Muat Ulang' : 'Buka'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingId(proj.id);
                                      setRenameDraft(proj.title);
                                      setConfirmDeleteId(null);
                                    }}
                                    title="Ubah nama proyek"
                                    className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteId(proj.id);
                                      setRenamingId(null);
                                    }}
                                    title="Hapus proyek dari cloud"
                                    className="p-1.5 rounded-lg bg-zinc-900 hover:bg-rose-950/60 border border-zinc-800 hover:border-rose-700/60 text-zinc-400 hover:text-rose-300 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
