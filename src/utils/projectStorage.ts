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
  VideoClip,
  VideoFilterSettings,
  ZoomKeyframe,
} from '../types/editor';

const DB_NAME = 'obeeMotion_workspace_db';
const DB_VERSION = 1;
const MEDIA_STORE = 'mediaBlobs';
const PROJECT_STORE = 'projectState';
const AUTOSAVE_KEY = 'autosave_v1';

export interface StoredMediaBlob {
  id: string;
  blob: Blob;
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
}

export interface StoredProjectSnapshot {
  id: string;
  savedAt: number;
  data: PersistedProjectData;
}

let dbPromise: Promise<IDBDatabase> | null = null;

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
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Gagal membuka database lokal obeeMotion.'));
    };
  });

  return dbPromise;
}

export async function saveMediaBlob(
  id: string,
  blob: Blob,
  name: string
): Promise<boolean> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      const record: StoredMediaBlob = {
        id,
        blob,
        name,
        type: blob.type || 'video/mp4',
        size: blob.size,
        savedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('[projectStorage] Failed to save media blob:', err);
    return false;
  }
}

export async function getMediaBlob(id: string): Promise<StoredMediaBlob | null> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise<StoredMediaBlob | null>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const store = tx.objectStore(MEDIA_STORE);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as StoredMediaBlob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[projectStorage] Failed to read media blob:', err);
    return null;
  }
}

export async function pruneUnusedMediaBlobs(activeMediaIds: Set<string>): Promise<void> {
  try {
    const db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const keys = keysReq.result as string[];
        keys.forEach((key) => {
          if (!activeMediaIds.has(String(key))) {
            store.delete(key);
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

export async function saveProjectSnapshot(
  data: PersistedProjectData
): Promise<{ ok: boolean; savedAt: number }> {
  const savedAt = Date.now();
  try {
    const db = await openWorkspaceDb();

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

    const record: StoredProjectSnapshot = {
      id: AUTOSAVE_KEY,
      savedAt,
      data: {
        ...data,
        currentProject: sanitizedProject,
        videoClips: sanitizedClips,
        brolls: sanitizedBrolls,
        bgmTrack: sanitizedBgm,
        explainerProject: sanitizedExplainer,
      },
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      tx.objectStore(PROJECT_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    return { ok: true, savedAt };
  } catch (err) {
    console.warn('[projectStorage] Failed to save project snapshot:', err);
    return { ok: false, savedAt };
  }
}

export async function loadProjectSnapshot(): Promise<StoredProjectSnapshot | null> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise<StoredProjectSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(PROJECT_STORE, 'readonly');
      const req = tx.objectStore(PROJECT_STORE).get(AUTOSAVE_KEY);
      req.onsuccess = () => resolve((req.result as StoredProjectSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[projectStorage] Failed to load project snapshot:', err);
    return null;
  }
}

export async function clearAllWorkspaceStorage(): Promise<boolean> {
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
        const totalBytes = rows.reduce((sum, r) => sum + (r.size || r.blob?.size || 0), 0);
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

