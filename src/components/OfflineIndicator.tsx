import React, { useState, useEffect } from 'react';
import { WifiOff, Wifi, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const { isOnline, justReconnected } = useOnlineStatus();
  const [dismissedOffline, setDismissedOffline] = useState(false);

  // Reset dismissal whenever the connection comes back online so future drops alert again
  useEffect(() => {
    if (isOnline) {
      setDismissedOffline(false);
    }
  }, [isOnline]);

  if (!isOnline && !dismissedOffline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-4 z-50 max-w-sm bg-zinc-900/95 border border-amber-500/40 rounded-xl px-3.5 py-2.5 shadow-2xl backdrop-blur-md flex items-start gap-2.5 text-zinc-100"
      >
        <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400 shrink-0 mt-0.5">
          <WifiOff className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold text-amber-300">Mode Offline Aktif</div>
          <p className="text-[11px] text-zinc-300 leading-snug mt-0.5">
            Editing, auto-save lokal & ekspor tetap berjalan. Fitur AI butuh koneksi internet.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismissedOffline(true)}
          className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          aria-label="Tutup pemberitahuan offline"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  if (isOnline && justReconnected) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-4 z-50 bg-zinc-900/95 border border-emerald-500/40 rounded-xl px-3.5 py-2 shadow-2xl backdrop-blur-md flex items-center gap-2 text-zinc-100"
      >
        <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
        <span className="text-xs font-semibold text-emerald-300">
          Kembali Online — Fitur AI siap digunakan
        </span>
      </div>
    );
  }

  return null;
};
