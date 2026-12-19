import {
  AspectRatio,
  BgmTrack,
  BrollItem,
  CaptionItem,
  ExplainerProject,
  LayoutSettings,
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
  captions: CaptionItem[];
  brolls: BrollItem[];
  scripts: ScriptItem[];
  stickers: StickerOverlay[];
  zoomKeyframes: ZoomKeyframe[];
  audioDucking: boolean;
  bgmTrack?: BgmTrack | null;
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

  const sanitizedBrolls: BrollItem[] = (data.brolls || []).map((b) => ({
    ...b,
    url: b.url && b.url.startsWith('blob:') ? '' : b.url,
  }));

  return {
    ...data,
    currentProject: sanitizedProject,
    videoClips: sanitizedClips,
    brolls: sanitizedBrolls,
    bgmTrack: sanitizedBgm,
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
    // Strip large inline data: images in shadow copy only (IndexedDB still holds full data)
    const compactData: PersistedProjectData = {
      ...record.data,
      brolls: record.data.brolls.map((b) => ({
        ...b,
        url: b.url && b.url.startsWith('data:') && b.url.length > 50_000 ? '' : b.url,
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
