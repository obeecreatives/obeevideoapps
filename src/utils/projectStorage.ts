import {
  AspectRatio,
  BgmTrack,
  BrollItem,
  CaptionItem,
  ExplainerProject,
  LayoutSettings,
  NarratorTrack,
  OverlayVideoTrack,
  PreviewQuality,
  ProjectThemePreset,
  SampleProject,
  ScriptItem,
  StickerOverlay,
  TrackVisibility,
  VideoClip,
  VideoFilterSettings,
  ZoomKeyframe,
} from '../types/editor';

const DB_NAME = 'obeeMotion_workspace_db';
const DB_VERSION = 1;
const MEDIA_STORE = 'mediaBlobs';
const PROJECT_STORE = 'projectState';
const AUTOSAVE_KEY = 'autosave_v1';
const SHADOW_STORAGE_KEY = 'obeeMotion_autosave_shadow_v1';
const MAX_ARRAY_BUFFER_BYTES = 350 * 1024 * 1024; // 350 MB threshold for owned ArrayBuffer cloning

export interface StoredMediaBlob {
  id: string;
  blob?: Blob;
  buffer?: ArrayBuffer;
  name: string;
  type: string;
  size: number;
  savedAt: number;
}

export interface PersistedProjectData {
  currentProject: SampleProject;
  aspectRatio: AspectRatio;
  duration: number;
  previewQuality: PreviewQuality;
  layoutSettings: LayoutSettings;
  filterSettings: VideoFilterSettings;
  projectTheme?: ProjectThemePreset;
  videoClips: VideoClip[];
  overlayVideoTracks?: OverlayVideoTrack[];
  captions: CaptionItem[];
  brolls: BrollItem[];
  scripts: ScriptItem[];
  stickers: StickerOverlay[];
  zoomKeyframes: ZoomKeyframe[];
  audioDucking: boolean;
  bgmTrack?: BgmTrack | null;
  narratorTrack?: NarratorTrack | null;
  explainerProject: ExplainerProject | null;
  explainerAudioMediaId?: string;
  rawTranscript?: string;
  transcriptSpan?: {
    startOffsetSec: number;
    durationSec: number;
    clipCount: number;
  } | null;
  trackVisibility?: TrackVisibility;
}

export interface StoredProjectSnapshot {
  id: string;
  savedAt: number;
  data: PersistedProjectData;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let persistenceRequested = false;

/** Request persistent browser storage so IndexedDB media blobs are protected from eviction. */
export function requestPersistentStorage(): void {
  if (persistenceRequested || typeof navigator === 'undefined') return;
  persistenceRequested = true;
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }
  } catch {
    // ignore unsupported environments
  }
}

function openWorkspaceDb(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.reject(new Error('IndexedDB tidak tersedia di browser ini.'));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PROJECT_STORE)) {
        db.createObjectStore(PROJECT_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Gagal membuka database lokal obeeMotion.'));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('Database lokal sedang terkunci oleh tab lain.'));
    };
  });

  return dbPromise;
}

/**
 * Persist binary media in IndexedDB as owned bytes (ArrayBuffer) so Chromium hard refreshes
 * never invalidate OS File handles from <input type="file">.
 */
export async function saveMediaBlob(
  id: string,
  blob: Blob,
  name: string
): Promise<boolean> {
  requestPersistentStorage();
  const mimeType = blob.type || 'video/mp4';

  const writeRecord = async (record: StoredMediaBlob): Promise<boolean> => {
    const db = await openWorkspaceDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };

  try {
    let record: StoredMediaBlob;
    if (blob.size <= MAX_ARRAY_BUFFER_BYTES && typeof blob.arrayBuffer === 'function') {
      const buffer = await blob.arrayBuffer();
      record = {
        id,
        buffer,
        name,
        type: mimeType,
        size: buffer.byteLength,
        savedAt: Date.now(),
      };
    } else {
      const detachedBlob = blob.slice(0, blob.size, mimeType);
      record = {
        id,
        blob: detachedBlob,
        name,
        type: mimeType,
        size: detachedBlob.size,
        savedAt: Date.now(),
      };
    }

    try {
      return await writeRecord(record);
    } catch {
      // Retry once after resetting db connection (recovers from transient hard-refresh close)
      dbPromise = null;
      return await writeRecord(record);
    }
  } catch (err) {
    console.warn('[projectStorage] Failed to save media blob:', err);
    return false;
  }
}

export async function getMediaBlob(id: string): Promise<(StoredMediaBlob & { blob: Blob }) | null> {
  const readOnce = async (): Promise<StoredMediaBlob | null> => {
    const db = await openWorkspaceDb();
    return await new Promise<StoredMediaBlob | null>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const store = tx.objectStore(MEDIA_STORE);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as StoredMediaBlob) || null);
      req.onerror = () => reject(req.error);
    });
  };

  try {
    let rec: StoredMediaBlob | null = null;
    try {
      rec = await readOnce();
    } catch {
      dbPromise = null;
      rec = await readOnce();
    }
    if (!rec) return null;

    if (rec.buffer instanceof ArrayBuffer && rec.buffer.byteLength > 0) {
      const reconstructed = new Blob([rec.buffer], { type: rec.type || 'video/mp4' });
      return { ...rec, blob: reconstructed };
    }
    if (rec.blob instanceof Blob && rec.blob.size > 0) {
      return { ...rec, blob: rec.blob };
    }
    return null;
  } catch (err) {
    console.warn('[projectStorage] Failed to read media blob:', err);
    return null;
  }
}

/**
 * Only prune media blobs not referenced by activeMediaIds AND older than minAgeMs (default 2 min),
 * preventing race conditions during rapid imports or hard refreshes.
 */
export async function pruneUnusedMediaBlobs(
  activeMediaIds: Set<string>,
  minAgeMs = 120_000
): Promise<void> {
  try {
    const db = await openWorkspaceDb();
    const now = Date.now();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredMediaBlob[]) || [];
        rows.forEach((row) => {
          const isOldEnough = !row.savedAt || now - row.savedAt >= minAgeMs;
          if (!activeMediaIds.has(String(row.id)) && isOldEnough) {
            store.delete(row.id);
          }
        });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('[projectStorage] Failed to prune unused media blobs:', err);
  }
}

function sanitizeProjectData(data: PersistedProjectData): PersistedProjectData {
  // Strip ephemeral blob: URLs from serialized copy (they are recreated from mediaId on load)
  const sanitizedClips: VideoClip[] = data.videoClips.map((clip) => ({
    ...clip,
    sourceUrl: clip.sourceUrl.startsWith('blob:') ? '' : clip.sourceUrl,
  }));

  const sanitizedProject: SampleProject = {
    ...data.currentProject,
    videoUrl: data.currentProject.videoUrl.startsWith('blob:')
      ? ''
      : data.currentProject.videoUrl,
  };

  const sanitizedExplainer = data.explainerProject
    ? {
        ...data.explainerProject,
        audioUrl: data.explainerProject.audioUrl?.startsWith('blob:')
          ? ''
          : data.explainerProject.audioUrl,
      }
    : null;

  const sanitizedBgm = data.bgmTrack
    ? {
        ...data.bgmTrack,
        url: data.bgmTrack.url.startsWith('blob:') ? '' : data.bgmTrack.url,
      }
    : null;

  const sanitizedNarrator = data.narratorTrack
    ? {
        ...data.narratorTrack,
        url: data.narratorTrack.url.startsWith('blob:') ? '' : data.narratorTrack.url,
      }
    : null;

  const sanitizedBrolls: BrollItem[] = (data.brolls || []).map((b) => ({
    ...b,
    url: b.url && b.url.startsWith('blob:') ? '' : b.url,
  }));

  const sanitizedOverlayTracks: OverlayVideoTrack[] = (data.overlayVideoTracks || []).map((track) => ({
    ...track,
    clips: (track.clips || []).map((clip) => ({
      ...clip,
      sourceUrl: clip.sourceUrl && clip.sourceUrl.startsWith('blob:') ? '' : clip.sourceUrl,
    })),
  }));

  return {
    ...data,
    currentProject: sanitizedProject,
    videoClips: sanitizedClips,
    overlayVideoTracks: sanitizedOverlayTracks,
    brolls: sanitizedBrolls,
    bgmTrack: sanitizedBgm,
    narratorTrack: sanitizedNarrator,
    explainerProject: sanitizedExplainer,
  };
}

/**
 * Synchronous localStorage shadow backup (runs in <1ms, guaranteed to finish inside
 * pagehide/beforeunload even on Ctrl+Shift+R hard refresh).
 */
export function saveProjectShadowSync(
  data: PersistedProjectData,
  savedAt = Date.now()
): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const record: StoredProjectSnapshot = {
      id: AUTOSAVE_KEY,
      savedAt,
      data: sanitizeProjectData(data),
    };
    const serialized = JSON.stringify(record);
    // Avoid exceeding localStorage ~5MB quota if base64 image data is huge
    if (serialized.length <= 3_800_000) {
      window.localStorage.setItem(SHADOW_STORAGE_KEY, serialized);
      return true;
    }
    // Strip large inline data: media in shadow copy only (IndexedDB still holds full data)
    const stripLargeDataUri = (u: string | undefined): string =>
      u && u.startsWith('data:') && u.length > 50_000 ? '' : u || '';

    const compactData: PersistedProjectData = {
      ...record.data,
      bgmTrack: record.data.bgmTrack
        ? { ...record.data.bgmTrack, url: stripLargeDataUri(record.data.bgmTrack.url) }
        : null,
      narratorTrack: record.data.narratorTrack
        ? { ...record.data.narratorTrack, url: stripLargeDataUri(record.data.narratorTrack.url) }
        : null,
      explainerProject: record.data.explainerProject
        ? {
            ...record.data.explainerProject,
            audioUrl: stripLargeDataUri(record.data.explainerProject.audioUrl),
          }
        : null,
      brolls: record.data.brolls.map((b) => ({
        ...b,
        url: stripLargeDataUri(b.url),
        motionGraphic: b.motionGraphic
          ? {
              ...b.motionGraphic,
              imageUrl:
                b.motionGraphic.imageUrl &&
                b.motionGraphic.imageUrl.startsWith('data:') &&
                b.motionGraphic.imageUrl.length > 50_000
                  ? undefined
                  : b.motionGraphic.imageUrl,
            }
          : undefined,
      })),
    };
    window.localStorage.setItem(
      SHADOW_STORAGE_KEY,
      JSON.stringify({ id: AUTOSAVE_KEY, savedAt, data: compactData })
    );
    return true;
  } catch {
    return false;
  }
}

function loadProjectShadowSync(): StoredProjectSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SHADOW_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredProjectSnapshot;
    if (parsed && parsed.data && typeof parsed.savedAt === 'number') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveProjectSnapshot(
  data: PersistedProjectData
): Promise<{ ok: boolean; savedAt: number }> {
  const savedAt = Date.now();
  const sanitized = sanitizeProjectData(data);

  // Write synchronous shadow copy FIRST so even an immediate hard refresh keeps every edit
  saveProjectShadowSync(sanitized, savedAt);

  const record: StoredProjectSnapshot = {
    id: AUTOSAVE_KEY,
    savedAt,
    data: sanitized,
  };

  const writeIdb = async () => {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      tx.objectStore(PROJECT_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };

  try {
    try {
      await writeIdb();
    } catch {
      dbPromise = null;
      await writeIdb();
    }
    return { ok: true, savedAt };
  } catch (err) {
    console.warn('[projectStorage] Failed to save project snapshot to IndexedDB:', err);
    return { ok: false, savedAt };
  }
}

export async function loadProjectSnapshot(): Promise<{
  snapshot: StoredProjectSnapshot | null;
  hadReadError: boolean;
}> {
  const shadowSnapshot = loadProjectShadowSync();
  let idbSnapshot: StoredProjectSnapshot | null = null;
  let hadReadError = false;

  const readIdb = async (): Promise<StoredProjectSnapshot | null> => {
    const db = await openWorkspaceDb();
    return await new Promise<StoredProjectSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readonly');
      const req = tx.objectStore(PROJECT_STORE).get(AUTOSAVE_KEY);
      req.onsuccess = () => resolve((req.result as StoredProjectSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
  };

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      idbSnapshot = await readIdb();
      hadReadError = false;
      break;
    } catch (err) {
      hadReadError = true;
      dbPromise = null;
      if (attempt < 2) {
        await new Promise((r) => window.setTimeout(r, 120 * (attempt + 1)));
      } else {
        console.warn('[projectStorage] Failed to load project snapshot from IndexedDB:', err);
      }
    }
  }

  // Pick whichever snapshot has the newer timestamp (protects edits made right before hard refresh)
  if (idbSnapshot && shadowSnapshot) {
    if (shadowSnapshot.savedAt > idbSnapshot.savedAt) {
      // Preserve any inline data URLs from IDB B-Rolls if shadow compacted them
      const idbBrollsById = new Map(
        (idbSnapshot.data.brolls || []).map((b) => [b.id, b])
      );
      const mergedBrolls = (shadowSnapshot.data.brolls || []).map((b) => {
        const prev = idbBrollsById.get(b.id);
        if (!prev) return b;
        return {
          ...b,
          url: b.url || prev.url,
          motionGraphic: b.motionGraphic
            ? {
                ...b.motionGraphic,
                imageUrl: b.motionGraphic.imageUrl || prev.motionGraphic?.imageUrl,
              }
            : b.motionGraphic,
        };
      });
      return {
        snapshot: {
          ...shadowSnapshot,
          data: {
            ...shadowSnapshot.data,
            brolls: mergedBrolls,
          },
        },
        hadReadError: false,
      };
    }
    return { snapshot: idbSnapshot, hadReadError: false };
  }

  return {
    snapshot: idbSnapshot || shadowSnapshot,
    hadReadError: hadReadError && !shadowSnapshot,
  };
}

export async function clearAllWorkspaceStorage(): Promise<boolean> {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SHADOW_STORAGE_KEY);
    }
  } catch {
    // ignore
  }

  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([MEDIA_STORE, PROJECT_STORE], 'readwrite');
      tx.objectStore(MEDIA_STORE).clear();
      tx.objectStore(PROJECT_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch (err) {
    console.warn('[projectStorage] Failed to clear workspace storage:', err);
    return false;
  }
}

export async function getWorkspaceStorageSummary(): Promise<{
  totalBytes: number;
  mediaCount: number;
}> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredMediaBlob[]) || [];
        const totalBytes = rows.reduce(
          (sum, r) => sum + (r.size || r.buffer?.byteLength || r.blob?.size || 0),
          0
        );
        resolve({ totalBytes, mediaCount: rows.length });
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return { totalBytes: 0, mediaCount: 0 };
  }
}

export function formatSavedTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/* -------------------------------------------------------------------------- */
/*  CapCut-Style Multi-Project Local Library (IDB + Trash + Ref-Count Media)  */
/* -------------------------------------------------------------------------- */

const LOCAL_PROJECT_PREFIX = 'local_proj_';
const ACTIVE_LOCAL_PROJECT_KEY = 'obeeMotion_active_local_project_id_v1';

export interface LocalProjectRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
  thumbnailDataUrl?: string;
  duration: number;
  aspectRatio: AspectRatio;
  clipsCount: number;
  estimatedBytes: number;
  cloudProjectId?: string | null;
  data: PersistedProjectData;
}

export interface LocalProjectSummary {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  thumbnailDataUrl?: string;
  duration: number;
  aspectRatio: AspectRatio;
  clipsCount: number;
  estimatedBytes: number;
  cloudProjectId?: string | null;
}

export function createLocalProjectId(): string {
  return `${LOCAL_PROJECT_PREFIX}${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export function isLocalProjectRecord(raw: unknown): raw is LocalProjectRecord {
  if (!raw || typeof raw !== 'object') return false;
  const rec = raw as Partial<LocalProjectRecord>;
  return (
    typeof rec.id === 'string' &&
    rec.id.startsWith(LOCAL_PROJECT_PREFIX) &&
    typeof rec.title === 'string' &&
    typeof rec.updatedAt === 'number' &&
    Boolean(rec.data)
  );
}

export function getActiveLocalProjectId(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const val = window.localStorage.getItem(ACTIVE_LOCAL_PROJECT_KEY);
    return val && val.startsWith(LOCAL_PROJECT_PREFIX) ? val : null;
  } catch {
    return null;
  }
}

export function setActiveLocalProjectId(projectId: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (projectId) {
      window.localStorage.setItem(ACTIVE_LOCAL_PROJECT_KEY, projectId);
    } else {
      window.localStorage.removeItem(ACTIVE_LOCAL_PROJECT_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function collectProjectMediaIds(data: PersistedProjectData | undefined | null): Set<string> {
  const ids = new Set<string>();
  if (!data) return ids;
  (data.videoClips || []).forEach((c) => {
    if (c.mediaId) ids.add(c.mediaId);
  });
  (data.overlayVideoTracks || []).forEach((track) => {
    (track.clips || []).forEach((c) => {
      if (c.mediaId) ids.add(c.mediaId);
    });
  });
  (data.brolls || []).forEach((b) => {
    if (b.mediaId) ids.add(b.mediaId);
  });
  if (data.bgmTrack?.mediaId) {
    ids.add(data.bgmTrack.mediaId);
  }
  if (data.narratorTrack?.mediaId) {
    ids.add(data.narratorTrack.mediaId);
  }
  if (data.explainerAudioMediaId) {
    ids.add(data.explainerAudioMediaId);
  }
  return ids;
}

export function formatBytesShort(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}G`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)}M`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)}K`;
  }
  return `${bytes}B`;
}

export function formatDurationMMSS(sec: number): string {
  const total = Math.max(0, Math.round(Number(sec) || 0));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

async function getMediaSizeMap(): Promise<Map<string, number>> {
  const sizeMap = new Map<string, number>();
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredMediaBlob[]) || [];
        for (const r of rows) {
          const sz = r.size || r.buffer?.byteLength || r.blob?.size || 0;
          sizeMap.set(String(r.id), sz);
        }
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore
  }
  return sizeMap;
}

function estimateProjectBytes(
  data: PersistedProjectData,
  mediaSizes: Map<string, number>
): number {
  let bytes = 0;
  const mediaIds = collectProjectMediaIds(data);
  mediaIds.forEach((mid) => {
    bytes += mediaSizes.get(mid) || 0;
  });
  // Add approximate JSON metadata size (~few KB)
  try {
    bytes += new Blob([JSON.stringify(data)]).size;
  } catch {
    bytes += 4096;
  }
  return bytes;
}

function toSummary(rec: LocalProjectRecord): LocalProjectSummary {
  return {
    id: rec.id,
    title: rec.title,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    deletedAt: rec.deletedAt ?? null,
    thumbnailDataUrl: rec.thumbnailDataUrl,
    duration: rec.duration,
    aspectRatio: rec.aspectRatio,
    clipsCount: rec.clipsCount,
    estimatedBytes: rec.estimatedBytes,
    cloudProjectId: rec.cloudProjectId ?? null,
  };
}

/**
 * Captures a compact 320x180 JPEG thumbnail from a video URL (blob: or CORS-enabled URL).
 * Gracefully returns undefined on timeout or tainted canvas.
 */
export async function captureVideoThumbnailDataUrl(
  videoUrl: string | undefined | null
): Promise<string | undefined> {
  if (!videoUrl || typeof document === 'undefined') return undefined;
  return await new Promise<string | undefined>((resolve) => {
    let settled = false;
    const finish = (val: string | undefined) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.pause();
      video.removeAttribute('src');
      video.load();
      resolve(val);
    };

    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    if (!videoUrl.startsWith('blob:') && !videoUrl.startsWith('data:')) {
      video.crossOrigin = 'anonymous';
    }

    const timer = window.setTimeout(() => finish(undefined), 3500);

    const drawFrame = () => {
      try {
        const vw = video.videoWidth || 320;
        const vh = video.videoHeight || 180;
        if (vw <= 0 || vh <= 0) {
          finish(undefined);
          return;
        }
        const targetW = 320;
        const targetH = Math.max(120, Math.min(360, Math.round((vh / vw) * targetW)));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(undefined);
          return;
        }
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        finish(dataUrl.length > 200 ? dataUrl : undefined);
      } catch {
        finish(undefined);
      }
    };

    video.onloadeddata = () => {
      const seekTarget =
        Number.isFinite(video.duration) && video.duration > 0.6
          ? Math.min(0.45, video.duration * 0.15)
          : 0;
      if (seekTarget > 0.05) {
        video.onseeked = drawFrame;
        try {
          video.currentTime = seekTarget;
        } catch {
          drawFrame();
        }
      } else {
        drawFrame();
      }
    };
    video.onerror = () => finish(undefined);
    video.src = videoUrl;
  });
}

async function readAllLocalProjectRecords(): Promise<LocalProjectRecord[]> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise<LocalProjectRecord[]>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readonly');
      const req = tx.objectStore(PROJECT_STORE).getAll();
      req.onsuccess = () => {
        const all = (req.result as unknown[]) || [];
        const records = all.filter(isLocalProjectRecord);
        records.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(records);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[projectStorage] Failed to list local projects:', err);
    return [];
  }
}

export async function listLocalProjects(): Promise<LocalProjectSummary[]> {
  const [records, mediaSizes] = await Promise.all([
    readAllLocalProjectRecords(),
    getMediaSizeMap(),
  ]);
  return records.map((rec) => {
    const computedBytes = estimateProjectBytes(rec.data, mediaSizes);
    return toSummary({ ...rec, estimatedBytes: computedBytes });
  });
}

export async function getLocalProject(
  projectId: string
): Promise<LocalProjectRecord | null> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise<LocalProjectRecord | null>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readonly');
      const req = tx.objectStore(PROJECT_STORE).get(projectId);
      req.onsuccess = () => {
        const res = req.result;
        resolve(isLocalProjectRecord(res) ? res : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[projectStorage] Failed to get local project:', err);
    return null;
  }
}

export async function saveLocalProject(
  projectId: string,
  data: PersistedProjectData,
  options?: {
    title?: string;
    thumbnailDataUrl?: string;
    cloudProjectId?: string | null;
    createdAt?: number;
  }
): Promise<{ ok: boolean; savedAt: number; record: LocalProjectRecord }> {
  const savedAt = Date.now();
  const sanitized = sanitizeProjectData(data);

  // Also keep legacy autosave + shadow sync updated for hard-refresh resilience
  saveProjectShadowSync(sanitized, savedAt);
  setActiveLocalProjectId(projectId);

  const existing = await getLocalProject(projectId);
  const mediaSizes = await getMediaSizeMap();
  const resolvedTitle =
    options?.title?.trim() ||
    sanitized.currentProject?.title?.trim() ||
    existing?.title ||
    'Proyek Tanpa Judul';

  const record: LocalProjectRecord = {
    id: projectId,
    title: resolvedTitle,
    createdAt: options?.createdAt ?? existing?.createdAt ?? savedAt,
    updatedAt: savedAt,
    deletedAt: existing?.deletedAt ?? null,
    thumbnailDataUrl: options?.thumbnailDataUrl ?? existing?.thumbnailDataUrl,
    duration: Math.max(0, Number(sanitized.duration) || 0),
    aspectRatio: sanitized.aspectRatio || '16:9',
    clipsCount: (sanitized.videoClips || []).length,
    estimatedBytes: estimateProjectBytes(sanitized, mediaSizes),
    cloudProjectId:
      options?.cloudProjectId !== undefined
        ? options.cloudProjectId
        : existing?.cloudProjectId ?? null,
    data: {
      ...sanitized,
      currentProject: {
        ...sanitized.currentProject,
        title: resolvedTitle,
      },
    },
  };

  const legacyAutosave: StoredProjectSnapshot = {
    id: AUTOSAVE_KEY,
    savedAt,
    data: record.data,
  };

  const writeBoth = async () => {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      const store = tx.objectStore(PROJECT_STORE);
      store.put(record);
      store.put(legacyAutosave);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };

  try {
    try {
      await writeBoth();
    } catch {
      dbPromise = null;
      await writeBoth();
    }
    return { ok: true, savedAt, record };
  } catch (err) {
    console.warn('[projectStorage] Failed to save local project:', err);
    return { ok: false, savedAt, record };
  }
}

export async function renameLocalProject(
  projectId: string,
  newTitle: string
): Promise<LocalProjectRecord | null> {
  const existing = await getLocalProject(projectId);
  if (!existing) return null;
  const trimmed = newTitle.trim();
  if (!trimmed) return existing;

  const updated: LocalProjectRecord = {
    ...existing,
    title: trimmed,
    updatedAt: Date.now(),
    data: {
      ...existing.data,
      currentProject: {
        ...existing.data.currentProject,
        title: trimmed,
      },
    },
  };

  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      tx.objectStore(PROJECT_STORE).put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return updated;
  } catch (err) {
    console.warn('[projectStorage] Failed to rename local project:', err);
    return null;
  }
}

export async function duplicateLocalProject(
  projectId: string
): Promise<LocalProjectRecord | null> {
  const existing = await getLocalProject(projectId);
  if (!existing) return null;
  const now = Date.now();
  const newId = createLocalProjectId();
  const copyTitle = existing.title.endsWith('-copy')
    ? `${existing.title} (2)`
    : `${existing.title}-copy`;

  const copyRecord: LocalProjectRecord = {
    ...existing,
    id: newId,
    title: copyTitle,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    cloudProjectId: null, // Detach cloud link so duplicate never overwrites original in Cloud
    data: {
      ...existing.data,
      currentProject: {
        ...existing.data.currentProject,
        id: `proj-${now}`,
        title: copyTitle,
      },
    },
  };

  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      tx.objectStore(PROJECT_STORE).put(copyRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return copyRecord;
  } catch (err) {
    console.warn('[projectStorage] Failed to duplicate local project:', err);
    return null;
  }
}

export async function moveLocalProjectToTrash(projectId: string): Promise<boolean> {
  const existing = await getLocalProject(projectId);
  if (!existing) return false;
  const trashed: LocalProjectRecord = {
    ...existing,
    deletedAt: Date.now(),
  };
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      tx.objectStore(PROJECT_STORE).put(trashed);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch (err) {
    console.warn('[projectStorage] Failed to move project to trash:', err);
    return false;
  }
}

export async function restoreLocalProjectFromTrash(projectId: string): Promise<boolean> {
  const existing = await getLocalProject(projectId);
  if (!existing) return false;
  const restored: LocalProjectRecord = {
    ...existing,
    deletedAt: null,
    updatedAt: Date.now(),
  };
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      tx.objectStore(PROJECT_STORE).put(restored);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch (err) {
    console.warn('[projectStorage] Failed to restore project from trash:', err);
    return false;
  }
}

/**
 * Reference-counted garbage collector: scans ALL local projects (active + Trash)
 * and ONLY deletes media blobs referenced by zero projects.
 */
export async function pruneUnreferencedMediaBlobsAcrossAllProjects(
  extraKeepIds?: Set<string>,
  minAgeMs = 30_000
): Promise<number> {
  try {
    const allProjects = await readAllLocalProjectRecords();
    const keepIds = new Set<string>();
    if (extraKeepIds) {
      extraKeepIds.forEach((id) => keepIds.add(id));
    }
    for (const proj of allProjects) {
      collectProjectMediaIds(proj.data).forEach((id) => keepIds.add(id));
    }

    const db = await openWorkspaceDb();
    const now = Date.now();
    let deletedCount = 0;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredMediaBlob[]) || [];
        rows.forEach((row) => {
          const isOldEnough = !row.savedAt || now - row.savedAt >= minAgeMs;
          if (!keepIds.has(String(row.id)) && isOldEnough) {
            store.delete(row.id);
            deletedCount += 1;
          }
        });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return deletedCount;
  } catch (err) {
    console.warn('[projectStorage] Failed to prune unreferenced media blobs:', err);
    return 0;
  }
}

export async function permanentlyDeleteLocalProject(
  projectId: string,
  activeEditorMediaIds?: Set<string>
): Promise<boolean> {
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      tx.objectStore(PROJECT_STORE).delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await pruneUnreferencedMediaBlobsAcrossAllProjects(activeEditorMediaIds, 0);
    return true;
  } catch (err) {
    console.warn('[projectStorage] Failed to permanently delete project:', err);
    return false;
  }
}

export async function emptyLocalProjectsTrash(
  activeEditorMediaIds?: Set<string>
): Promise<number> {
  try {
    const all = await readAllLocalProjectRecords();
    const trashed = all.filter((p) => Boolean(p.deletedAt));
    if (trashed.length === 0) return 0;

    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      const store = tx.objectStore(PROJECT_STORE);
      trashed.forEach((p) => store.delete(p.id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await pruneUnreferencedMediaBlobsAcrossAllProjects(activeEditorMediaIds, 0);
    return trashed.length;
  } catch (err) {
    console.warn('[projectStorage] Failed to empty trash:', err);
    return 0;
  }
}

/**
 * Seamlessly migrates a pre-existing single-slot `autosave_v1` workspace into the
 * multi-project library on first boot so zero user edits are ever lost.
 */
export async function migrateLegacyAutosaveIfNeeded(): Promise<{
  activeProject: LocalProjectRecord | null;
  allProjects: LocalProjectSummary[];
}> {
  const existing = await readAllLocalProjectRecords();
  const activeId = getActiveLocalProjectId();

  if (existing.length > 0) {
    const foundActive =
      (activeId && existing.find((p) => p.id === activeId && !p.deletedAt)) ||
      existing.find((p) => !p.deletedAt) ||
      null;
    if (foundActive) {
      setActiveLocalProjectId(foundActive.id);
    }
    const summaries = await listLocalProjects();
    return { activeProject: foundActive, allProjects: summaries };
  }

  // No multi-project records yet — check if there is a legacy autosave_v1 snapshot to migrate
  const { snapshot } = await loadProjectSnapshot();
  if (snapshot?.data) {
    const migratedId = createLocalProjectId();
    const saved = await saveLocalProject(migratedId, snapshot.data, {
      title: snapshot.data.currentProject?.title || 'Proyek Sebelumnya',
      createdAt: snapshot.savedAt,
    });
    const summaries = await listLocalProjects();
    return { activeProject: saved.record, allProjects: summaries };
  }

  return { activeProject: null, allProjects: [] };
}

