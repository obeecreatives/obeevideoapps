import React, { useState } from 'react';
import { DownloadCloud, Share, PlusSquare, WifiOff, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'drawer';
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onAction,
}) => {
  const { isInstalled, isInstallable, isIOS, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Automatically hide install UI when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await promptInstall();
      if (outcome !== 'unavailable') {
        onAction?.();
        return;
      }
    }
    setShowGuideModal(true);
  };

  const closeModal = () => {
    setShowGuideModal(false);
    onAction?.();
  };

  return (
    <>
      {variant === 'drawer' ? (
        <button
          type="button"
          onClick={handleClick}
          className="flex items-center gap-2 p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 font-semibold transition-colors cursor-pointer"
        >
          <DownloadCloud className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="text-left">
            <div>Install App</div>
            <div className="text-[10px] text-zinc-400 font-normal">Mode Offline PWA</div>
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#181a1f] hover:bg-[#242832] border border-zinc-800 text-zinc-300 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Pasang obeeMotion sebagai aplikasi offline (PWA)"
        >
          <DownloadCloud className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden xl:inline">Install App</span>
        </button>
      )}

      {showGuideModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-2xl relative text-zinc-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  <DownloadCloud className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-zinc-100">Install obeeMotion (PWA Offline)</h4>
                  <p className="text-[11px] text-zinc-400">Buka layaknya aplikasi native & bekerja tanpa internet</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                aria-label="Tutup Panduan Install"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-xs text-zinc-300 space-y-2.5 bg-zinc-950 p-3.5 rounded-xl border border-zinc-800">
                <li className="flex items-start gap-2">
                  <span className="font-mono text-cyan-400 font-bold">1.</span>
                  <span>
                    Ketuk tombol <strong className="text-white inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 text-cyan-400 inline" /> Bagikan (Share)</strong> di bilah bawah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-cyan-400 font-bold">2.</span>
                  <span>
                    Pilih <strong className="text-white inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 text-cyan-400 inline" /> Tambahkan ke Layar Utama</strong> (Add to Home Screen).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-cyan-400 font-bold">3.</span>
                  <span>Ketuk <strong className="text-emerald-400">Tambah</strong> di pojok kanan atas.</span>
                </li>
              </ol>
            ) : (
              <ol className="text-xs text-zinc-300 space-y-2 list-decimal list-inside bg-zinc-950 p-3.5 rounded-xl border border-zinc-800">
                <li>
                  Klik ikon <strong className="text-emerald-400">Install</strong> di ujung kanan bilah alamat Chrome atau Edge.
                </li>
                <li>
                  Atau buka menu browser (<strong className="text-zinc-100">⋮</strong>) lalu pilih{' '}
                  <strong className="text-zinc-100">"Install obeeMotion"</strong> /{' '}
                  <strong className="text-zinc-100">"Tambahkan ke Layar Utama"</strong>.
                </li>
                <li>
                  Setelah terpasang, aplikasi dapat dibuka langsung dari desktop atau layar utama HP.
                </li>
              </ol>
            )}

            <div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80 space-y-1.5 text-[11px] text-zinc-400">
              <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
                <WifiOff className="w-3.5 h-3.5 text-cyan-400" />
                <span>Yang berjalan 100% Offline:</span>
              </div>
              <div className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>Editing timeline, filter, motion B-Roll, auto-save proyek lokal, dan ekspor video / SRT / FCPXML.</span>
              </div>
              <p className="text-zinc-500 pl-5">
                Catatan: Fitur AI (Auto-Subtitle AI, AI Director, AI Explainer) tetap membutuhkan koneksi internet.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-xs font-bold text-black cursor-pointer transition-colors"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
