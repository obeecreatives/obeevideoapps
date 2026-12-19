import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan tidak terduga pada aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ErrorBoundary] Uncaught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage =
        'Terjadi kendala saat memuat data. Silakan muat ulang halaman untuk melanjutkan.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMessage =
          'Akses data cloud ditolak oleh aturan keamanan. Pastikan kamu sudah login dengan akun Google yang benar.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendlyMessage =
          'Batas kuota harian penyimpanan cloud sedang tercapai. Proyek lokal di perangkat kamu tetap aman.';
      }

      return (
        <div className="min-h-screen w-screen bg-[#0a0b0e] text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#16181d] border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">obeeMotion Mengalami Kendala</h2>
                <p className="text-xs text-zinc-400">Perlindungan Data Aktif</p>
              </div>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">{friendlyMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Muat Ulang obeeMotion</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
