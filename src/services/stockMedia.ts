export type StockMediaSource = 'pexels' | 'pixabay' | 'wikimedia';
export type StockMediaType = 'video' | 'image';

export interface StockMediaItem {
  id: string;
  source: StockMediaSource;
  type: StockMediaType;
  title: string;
  author: string;
  authorUrl?: string;
  pageUrl?: string;
  previewImageUrl: string;
  previewVideoUrl?: string;
  downloadUrl: string;
  width: number;
  height: number;
  durationSec?: number;
  mimeType: string;
}

export interface StockProvidersStatus {
  pexels: boolean;
  pixabay: boolean;
  wikimedia: boolean;
}

export interface StockSearchResponse {
  items: StockMediaItem[];
  query: string;
  translatedQuery: string;
  page: number;
  providers: StockProvidersStatus;
}

export async function searchStockMedia(params: {
  query: string;
  type: 'all' | 'video' | 'image';
  source: 'all' | StockMediaSource;
  orientation: 'all' | 'landscape' | 'portrait' | 'square';
  page?: number;
  perPage?: number;
}): Promise<StockSearchResponse> {
  const qs = new URLSearchParams({
    q: params.query.trim(),
    type: params.type,
    source: params.source,
    orientation: params.orientation,
    page: String(params.page || 1),
    perPage: String(params.perPage || 12),
  });

  const resp = await fetch(`/api/stock/search?${qs.toString()}`);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error || 'Gagal mencari stok B-Roll.');
  }
  return data as StockSearchResponse;
}

export function buildSafeFileNameFromStockItem(item: StockMediaItem): string {
  const ext = item.mimeType.includes('mp4')
    ? 'mp4'
    : item.mimeType.includes('webm')
    ? 'webm'
    : item.mimeType.includes('png')
    ? 'png'
    : item.mimeType.includes('webp')
    ? 'webp'
    : item.type === 'video'
    ? 'mp4'
    : 'jpg';
  const cleanTitle = (item.title || 'broll')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `${item.source}-${cleanTitle || 'broll'}.${ext}`;
}

/**
 * Downloads the chosen stock video or image via our backend proxy so it has zero CORS issues
 * on <canvas> export and can be persisted cleanly into IndexedDB.
 */
export async function downloadStockMediaBlob(
  item: StockMediaItem
): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  const fileName = buildSafeFileNameFromStockItem(item);
  const qs = new URLSearchParams({
    url: item.downloadUrl,
    filename: fileName,
  });
  const resp = await fetch(`/api/stock/download?${qs.toString()}`);
  if (!resp.ok) {
    const errJson = await resp.json().catch(() => null);
    throw new Error(errJson?.error || 'Gagal mengunduh file media stok.');
  }
  const blob = await resp.blob();
  const mimeType = blob.type || item.mimeType || (item.type === 'video' ? 'video/mp4' : 'image/jpeg');
  return { blob, fileName, mimeType };
}

export function triggerDeviceDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
