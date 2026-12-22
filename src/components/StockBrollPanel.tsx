import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Video,
  Image as ImageIcon,
  Download,
  Plus,
  Loader2,
  Check,
  Sparkles,
  ExternalLink,
  AlertCircle,
  Maximize2,
  PictureInPicture2,
} from 'lucide-react';
import { AspectRatio } from '../types/editor';
import {
  StockMediaItem,
  StockMediaSource,
  StockProvidersStatus,
  downloadStockMediaBlob,
  searchStockMedia,
  triggerDeviceDownload,
} from '../services/stockMedia';

export interface InsertedStockBrollPayload {
  item: StockMediaItem;
  blob: Blob;
  fileName: string;
  placementMode: 'cutaway' | 'overlay';
}

interface StockBrollPanelProps {
  aspectRatio: AspectRatio;
  currentTime: number;
  onInsertStockBroll: (payload: InsertedStockBrollPayload) => Promise<void> | void;
}

const QUICK_TOPICS = [
  'Kantor',
  'Bisnis',
  'Teknologi',
  'Uang',
  'Kota',
  'Kopi',
  'Alam',
  'Tim Kerja',
];

function formatSecBadge(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return '';
  const rounded = Math.max(1, Math.round(sec));
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getSourceBadgeStyle(source: StockMediaSource): { label: string; className: string } {
  switch (source) {
    case 'pexels':
      return {
        label: 'Pexels',
        className: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
      };
    case 'pixabay':
      return {
        label: 'Pixabay',
        className: 'bg-sky-500/20 border-sky-400/50 text-sky-200',
      };
    case 'wikimedia':
    default:
      return {
        label: 'Wikimedia',
        className: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
      };
  }
}

export const StockBrollPanel: React.FC<StockBrollPanelProps> = ({
  aspectRatio,
  currentTime,
  onInsertStockBroll,
}) => {
  const [query, setQuery] = useState('Bisnis');
  const [mediaType, setMediaType] = useState<'all' | 'video' | 'image'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | StockMediaSource>('all');
  const [orientationMode, setOrientationMode] = useState<'auto' | 'all' | 'landscape' | 'portrait'>('auto');
  const [placementMode, setPlacementMode] = useState<'cutaway' | 'overlay'>('cutaway');

  const [items, setItems] = useState<StockMediaItem[]>([]);
  const [providers, setProviders] = useState<StockProvidersStatus | null>(null);
  const [translatedQuery, setTranslatedQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [busyAction, setBusyAction] = useState<{ id: string; kind: 'insert' | 'download' } | null>(null);
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const [hoveredVideoId, setHoveredVideoId] = useState<string | null>(null);

  const resolvedOrientation: 'all' | 'landscape' | 'portrait' | 'square' =
    orientationMode === 'auto'
      ? aspectRatio === '9:16' || aspectRatio === '4:5'
        ? 'portrait'
        : aspectRatio === '1:1'
        ? 'square'
        : 'landscape'
      : orientationMode;

  const runSearch = useCallback(
    async (
      targetQuery: string,
      targetPage: number,
      append: boolean,
      overrides?: {
        type?: 'all' | 'video' | 'image';
        source?: 'all' | StockMediaSource;
        orientation?: 'all' | 'landscape' | 'portrait' | 'square';
      }
    ) => {
      const q = targetQuery.trim();
      if (!q) return;

      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsSearching(true);
      }
      setErrorMsg(null);

      try {
        const res = await searchStockMedia({
          query: q,
          type: overrides?.type ?? mediaType,
          source: overrides?.source ?? sourceFilter,
          orientation: overrides?.orientation ?? resolvedOrientation,
          page: targetPage,
          perPage: 12,
        });
        setProviders(res.providers);
        setTranslatedQuery(res.translatedQuery);
        setPage(targetPage);
        setItems((prev) => {
          if (!append) return res.items;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...res.items.filter((x) => !seen.has(x.id))];
        });
      } catch (err: any) {
        setErrorMsg(err?.message || 'Gagal memuat hasil stok B-Roll.');
      } finally {
        setIsSearching(false);
        setIsLoadingMore(false);
      }
    },
    [mediaType, sourceFilter, resolvedOrientation]
  );

  // Initial search on mount so the panel feels alive right away
  useEffect(() => {
    runSearch('Bisnis', 1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query, 1, false);
  };

  const handleInsertToTimeline = async (item: StockMediaItem) => {
    if (busyAction) return;
    setBusyAction({ id: item.id, kind: 'insert' });
    setErrorMsg(null);
    try {
      const { blob, fileName } = await downloadStockMediaBlob(item);
      await onInsertStockBroll({
        item,
        blob,
        fileName,
        placementMode,
      });
      setRecentlyAddedId(item.id);
      window.setTimeout(() => {
        setRecentlyAddedId((prev) => (prev === item.id ? null : prev));
      }, 2200);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunduh & memasukkan B-Roll ke timeline.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadToDevice = async (item: StockMediaItem) => {
    if (busyAction) return;
    setBusyAction({ id: item.id, kind: 'download' });
    setErrorMsg(null);
    try {
      const { blob, fileName } = await downloadStockMediaBlob(item);
      triggerDeviceDownload(blob, fileName);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunduh file ke perangkat.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Search Bar */}
      <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari B-Roll (cth: kantor, uang, kota)..."
            className="w-full bg-[#111318] border border-zinc-800 focus:border-cyan-400/70 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={isSearching || !query.trim()}
          className="px-2.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors shrink-0"
        >
          {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Cari'}
        </button>
      </form>

      {/* Quick Indonesian Topic Chips */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none">
        {QUICK_TOPICS.map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => {
              setQuery(topic);
              runSearch(topic, 1, false);
            }}
            className={`px-2 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
              query.toLowerCase() === topic.toLowerCase()
                ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
                : 'bg-[#14171f] hover:bg-zinc-800 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {topic}
          </button>
        ))}
      </div>

      {/* Filters Row: Media Type + Source + Orientation */}
      <div className="grid grid-cols-3 gap-1">
        <select
          value={mediaType}
          onChange={(e) => {
            const next = e.target.value as 'all' | 'video' | 'image';
            setMediaType(next);
            runSearch(query, 1, false, { type: next });
          }}
          aria-label="Tipe media stok"
          className="bg-[#14171f] border border-zinc-800 rounded-md px-1.5 py-1 text-[10px] text-zinc-200 outline-none cursor-pointer"
        >
          <option value="all" className="bg-zinc-900">Semua Media</option>
          <option value="video" className="bg-zinc-900">Video Saja</option>
          <option value="image" className="bg-zinc-900">Foto Saja</option>
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => {
            const next = e.target.value as 'all' | StockMediaSource;
            setSourceFilter(next);
            runSearch(query, 1, false, { source: next });
          }}
          aria-label="Sumber stok"
          className="bg-[#14171f] border border-zinc-800 rounded-md px-1.5 py-1 text-[10px] text-zinc-200 outline-none cursor-pointer"
        >
          <option value="all" className="bg-zinc-900">Semua Sumber</option>
          <option value="pexels" className="bg-zinc-900" disabled={providers ? !providers.pexels : false}>
            Pexels {providers && !providers.pexels ? '(Key)' : ''}
          </option>
          <option value="pixabay" className="bg-zinc-900" disabled={providers ? !providers.pixabay : false}>
            Pixabay {providers && !providers.pixabay ? '(Key)' : ''}
          </option>
          <option value="wikimedia" className="bg-zinc-900">Wikimedia</option>
        </select>

        <select
          value={orientationMode}
          onChange={(e) => {
            const next = e.target.value as 'auto' | 'all' | 'landscape' | 'portrait';
            setOrientationMode(next);
            const effOrient =
              next === 'auto'
                ? aspectRatio === '9:16' || aspectRatio === '4:5'
                  ? 'portrait'
                  : aspectRatio === '1:1'
                  ? 'square'
                  : 'landscape'
                : next;
            runSearch(query, 1, false, { orientation: effOrient });
          }}
          aria-label="Orientasi stok"
          className="bg-[#14171f] border border-zinc-800 rounded-md px-1.5 py-1 text-[10px] text-zinc-200 outline-none cursor-pointer"
        >
          <option value="auto" className="bg-zinc-900">Auto ({aspectRatio})</option>
          <option value="all" className="bg-zinc-900">Semua Rasio</option>
          <option value="landscape" className="bg-zinc-900">16:9 Landscape</option>
          <option value="portrait" className="bg-zinc-900">9:16 Vertikal</option>
        </select>
      </div>

      {/* Placement Mode Toggle when inserting into Timeline */}
      <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-[#111318] border border-zinc-800/80 text-[10px]">
        <span className="text-zinc-400">Mode sisip di {currentTime.toFixed(1)}s:</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPlacementMode('cutaway')}
            className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer transition-colors ${
              placementMode === 'cutaway'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 font-semibold'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
            title="B-Roll tampil penuh menutupi layar (Cutaway)"
          >
            <Maximize2 className="w-2.5 h-2.5" />
            <span>Penuh</span>
          </button>
          <button
            type="button"
            onClick={() => setPlacementMode('overlay')}
            className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer transition-colors ${
              placementMode === 'overlay'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50 font-semibold'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
            title="B-Roll tampil sebagai jendela mengambang di atas pembicara (PIP Overlay)"
          >
            <PictureInPicture2 className="w-2.5 h-2.5" />
            <span>Overlay</span>
          </button>
        </div>
      </div>

      {/* Provider Activation Hint (shown softly only if Pexels & Pixabay keys aren't set yet) */}
      {providers && !providers.pexels && !providers.pixabay && (
        <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-200/90 leading-relaxed flex items-start gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Saat ini menggunakan <strong>Wikimedia Commons</strong> (gratis tanpa API key). Untuk hasil video HD <strong>Pexels</strong> &amp; <strong>Pixabay</strong>, tambahkan <code className="font-mono text-amber-100">PEXELS_API_KEY</code> / <code className="font-mono text-amber-100">PIXABAY_API_KEY</code> di pengaturan server.
          </span>
        </div>
      )}

      {translatedQuery && translatedQuery.toLowerCase() !== query.trim().toLowerCase() && (
        <div className="text-[10px] text-zinc-500 px-0.5">
          Kata kunci global: <span className="font-mono text-zinc-400">{translatedQuery}</span>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div className="px-2.5 py-2 rounded-lg bg-rose-950/50 border border-rose-500/40 text-[11px] text-rose-200 flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search Results Grid */}
      {isSearching ? (
        <div className="py-10 flex flex-col items-center justify-center gap-2 text-zinc-400 text-xs">
          <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
          <span>Mencari stok B-Roll...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="py-8 text-center text-[11px] text-zinc-500 border border-dashed border-zinc-800 rounded-xl px-3">
          Tidak ada hasil untuk "{query}". Coba kata kunci yang lebih umum (mis. <em>office, city, finance</em>).
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {items.map((item) => {
            const sourceBadge = getSourceBadgeStyle(item.source);
            const isInserting = busyAction?.id === item.id && busyAction.kind === 'insert';
            const isDownloading = busyAction?.id === item.id && busyAction.kind === 'download';
            const isAdded = recentlyAddedId === item.id;
            const showHoverVideo =
              item.type === 'video' && item.previewVideoUrl && hoveredVideoId === item.id;

            return (
              <div
                key={item.id}
                onMouseEnter={() => {
                  if (item.type === 'video') setHoveredVideoId(item.id);
                }}
                onMouseLeave={() => {
                  if (hoveredVideoId === item.id) setHoveredVideoId(null);
                }}
                className="rounded-xl overflow-hidden bg-[#111318] border border-zinc-800/90 hover:border-cyan-400/60 transition-colors flex flex-col group"
              >
                {/* Media Preview */}
                <div className="relative aspect-[16/10] w-full bg-[#0b0d12] overflow-hidden">
                  {showHoverVideo ? (
                    <video
                      src={item.previewVideoUrl}
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={item.previewImageUrl}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  )}

                  {/* Top-Left: Type + Duration */}
                  <div className="absolute top-1 left-1 flex items-center gap-1">
                    <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/75 text-[9px] font-mono text-zinc-100">
                      {item.type === 'video' ? (
                        <Video className="w-2.5 h-2.5 text-cyan-300" />
                      ) : (
                        <ImageIcon className="w-2.5 h-2.5 text-amber-300" />
                      )}
                      {item.type === 'video' && item.durationSec
                        ? formatSecBadge(item.durationSec)
                        : 'Foto'}
                    </span>
                  </div>

                  {/* Top-Right: Source Badge */}
                  <span
                    className={`absolute top-1 right-1 px-1 py-0.5 rounded border text-[8px] font-bold backdrop-blur-sm ${sourceBadge.className}`}
                  >
                    {sourceBadge.label}
                  </span>
                </div>

                {/* Title + Author + Action Buttons */}
                <div className="p-1.5 flex-1 flex flex-col justify-between gap-1.5">
                  <div className="min-w-0">
                    <div
                      className="text-[11px] font-semibold text-zinc-100 truncate"
                      title={item.title}
                    >
                      {item.title}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[9px] text-zinc-500">
                      <span className="truncate">{item.author}</span>
                      {item.pageUrl && item.pageUrl.startsWith('https://') && (
                        <a
                          href={item.pageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-zinc-500 hover:text-cyan-300 shrink-0"
                          title="Lihat halaman sumber"
                        >
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleInsertToTimeline(item)}
                      disabled={Boolean(busyAction)}
                      className={`flex-1 py-1 px-1.5 rounded-md text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-55 ${
                        isAdded
                          ? 'bg-emerald-500 text-black'
                          : 'bg-cyan-400 hover:bg-cyan-300 text-black'
                      }`}
                      title="Unduh otomatis & masukkan langsung sebagai B-Roll di posisi playhead"
                    >
                      {isInserting ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Unduh...</span>
                        </>
                      ) : isAdded ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Masuk!</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3 stroke-[2.5]" />
                          <span>B-Roll</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadToDevice(item)}
                      disabled={Boolean(busyAction)}
                      className="p-1 rounded-md bg-[#1a1d26] hover:bg-zinc-700 border border-zinc-700/80 text-zinc-300 hover:text-white cursor-pointer transition-colors disabled:opacity-55"
                      title="Unduh file asli ke perangkat"
                      aria-label="Unduh file asli ke perangkat"
                    >
                      {isDownloading ? (
                        <Loader2 className="w-3 h-3 animate-spin text-cyan-400" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Load More Pagination */}
      {items.length > 0 && !isSearching && (
        <button
          type="button"
          onClick={() => runSearch(query, page + 1, true)}
          disabled={isLoadingMore}
          className="w-full py-1.5 rounded-lg bg-[#14171f] hover:bg-zinc-800 border border-zinc-800 text-[11px] font-semibold text-zinc-300 hover:text-white cursor-pointer transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          {isLoadingMore ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
              <span>Memuat lainnya...</span>
            </>
          ) : (
            <span>Muat Lebih Banyak</span>
          )}
        </button>
      )}
    </div>
  );
};
