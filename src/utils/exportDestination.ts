// Browser File System Access API helpers for choosing & remembering a render destination folder
// Works natively in Chrome/Edge desktop & installed PWA, with safe fallback for unsupported browsers or cross-origin iframes.

export interface FSWritableStream {
  write: (data: Blob | BufferSource | string) => Promise<void>;
  close: () => Promise<void>;
}

export interface FSFileHandle {
  kind: 'file';
  name: string;
  createWritable: () => Promise<FSWritableStream>;
}

export interface FSDirectoryHandle {
  kind: 'directory';
  name: string;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<FSFileHandle>;
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

type WindowWithFS = Window & {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FSDirectoryHandle>;
  showSaveFilePicker?: (options?: {
    id?: string;
    suggestedName?: string;
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<FSFileHandle>;
};

const PREFS_DB_NAME = 'obeeMotion_export_prefs_v1';
const PREFS_DB_VERSION = 1;
const HANDLES_STORE = 'handles';
const EXPORT_DIR_KEY = 'defaultExportDirectory';

function openPrefsDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(PREFS_DB_NAME, PREFS_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HANDLES_STORE)) {
        db.createObjectStore(HANDLES_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open export prefs DB'));
  });
}

export function isDirectoryPickerSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as WindowWithFS).showDirectoryPicker === 'function';
}

export function isSaveFilePickerSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as WindowWithFS).showSaveFilePicker === 'function';
}

export async function saveDirectoryHandle(handle: FSDirectoryHandle): Promise<void> {
  try {
    const db = await openPrefsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HANDLES_STORE, 'readwrite');
      tx.objectStore(HANDLES_STORE).put(handle, EXPORT_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('[exportDestination] Could not persist directory handle:', err);
  }
}

export async function loadSavedDirectoryHandle(): Promise<FSDirectoryHandle | null> {
  try {
    const db = await openPrefsDB();
    const handle = await new Promise<FSDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(HANDLES_STORE, 'readonly');
      const req = tx.objectStore(HANDLES_STORE).get(EXPORT_DIR_KEY);
      req.onsuccess = () => resolve((req.result as FSDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (handle && handle.kind === 'directory' && typeof handle.getFileHandle === 'function') {
      return handle;
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearSavedDirectoryHandle(): Promise<void> {
  try {
    const db = await openPrefsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HANDLES_STORE, 'readwrite');
      tx.objectStore(HANDLES_STORE).delete(EXPORT_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function ensureDirectoryPermission(
  handle: FSDirectoryHandle,
  allowPrompt: boolean
): Promise<boolean> {
  try {
    if (typeof handle.queryPermission === 'function') {
      const state = await handle.queryPermission({ mode: 'readwrite' });
      if (state === 'granted') return true;
      if (!allowPrompt) return false;
    }
    if (allowPrompt && typeof handle.requestPermission === 'function') {
      const next = await handle.requestPermission({ mode: 'readwrite' });
      return next === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

export async function pickExportDirectory(): Promise<{
  handle: FSDirectoryHandle | null;
  cancelled?: boolean;
  iframeBlocked?: boolean;
  error?: string;
}> {
  const picker = (window as WindowWithFS).showDirectoryPicker;
  if (typeof picker !== 'function') {
    return {
      handle: null,
      error: 'Browser ini belum mendukung pemilihan folder langsung. Gunakan Chrome/Edge desktop atau unduh langsung.',
    };
  }

  try {
    const handle = await picker({
      id: 'obeemotion-export-dir',
      mode: 'readwrite',
      startIn: 'videos',
    });
    await saveDirectoryHandle(handle);
    return { handle };
  } catch (err: unknown) {
    const e = err as { name?: string; message?: string };
    if (e?.name === 'AbortError') {
      return { handle: null, cancelled: true };
    }
    if (e?.name === 'SecurityError') {
      return {
        handle: null,
        iframeBlocked: true,
        error:
          'Pemilih folder sistem dibatasi di mode preview iframe. Buka obeeMotion di tab baru atau install sebagai PWA untuk memilih folder tujuan langsung.',
      };
    }
    return {
      handle: null,
      error: e?.message || 'Gagal membuka dialog pemilihan folder.',
    };
  }
}

export async function writeBlobToDirectory(
  handle: FSDirectoryHandle,
  filename: string,
  blob: Blob,
  allowPrompt = true
): Promise<{
  ok: boolean;
  savedLabel?: string;
  permissionDenied?: boolean;
  error?: string;
}> {
  try {
    const allowed = await ensureDirectoryPermission(handle, allowPrompt);
    if (!allowed) {
      return {
        ok: false,
        permissionDenied: true,
        error: `Izin tulis ke folder "${handle.name}" belum diberikan. Klik tombol simpan untuk memberi izin.`,
      };
    }

    const safeName = filename.replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').trim() || 'obeemotion-export.mp4';
    const fileHandle = await handle.getFileHandle(safeName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();

    return {
      ok: true,
      savedLabel: `${handle.name}/${safeName}`,
    };
  } catch (err: unknown) {
    const e = err as { name?: string; message?: string };
    if (e?.name === 'AbortError') {
      return { ok: false, error: 'Penyimpanan dibatalkan.' };
    }
    return {
      ok: false,
      error: e?.message || `Gagal menyimpan file ke folder "${handle.name}".`,
    };
  }
}

const FILE_PICKER_ACCEPT: Record<
  'mp4' | 'webm' | 'srt' | 'fcpxml' | 'json',
  { description: string; accept: Record<string, string[]> }
> = {
  mp4: { description: 'Video MP4', accept: { 'video/mp4': ['.mp4'] } },
  webm: { description: 'Video WebM', accept: { 'video/webm': ['.webm'] } },
  srt: { description: 'Subtitle SRT', accept: { 'application/x-subrip': ['.srt'] } },
  fcpxml: { description: 'Final Cut / NLE XML', accept: { 'application/xml': ['.fcpxml'] } },
  json: { description: 'JSON Timeline', accept: { 'application/json': ['.json'] } },
};

export async function saveBlobWithFilePicker(
  blob: Blob,
  suggestedName: string,
  ext: 'mp4' | 'webm' | 'srt' | 'fcpxml' | 'json'
): Promise<{
  ok: boolean;
  fileName?: string;
  cancelled?: boolean;
  iframeBlocked?: boolean;
  error?: string;
}> {
  const picker = (window as WindowWithFS).showSaveFilePicker;
  if (typeof picker !== 'function') {
    return { ok: false, error: 'Save As dialog tidak didukung di browser ini.' };
  }

  try {
    const safeSuggested =
      suggestedName.replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').trim() || `obeemotion-export.${ext}`;
    const fileHandle = await picker({
      id: 'obeemotion-export-file',
      suggestedName: safeSuggested,
      startIn: ext === 'mp4' || ext === 'webm' ? 'videos' : 'documents',
      types: [FILE_PICKER_ACCEPT[ext]],
    });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return { ok: true, fileName: fileHandle.name };
  } catch (err: unknown) {
    const e = err as { name?: string; message?: string };
    if (e?.name === 'AbortError') {
      return { ok: false, cancelled: true };
    }
    if (e?.name === 'SecurityError') {
      return {
        ok: false,
        iframeBlocked: true,
        error:
          'Dialog "Simpan Sebagai" dibatasi di dalam preview iframe. File dialihkan ke unduhan browser biasa — buka di tab penuh / PWA untuk memilih folder tujuan.',
      };
    }
    return { ok: false, error: e?.message || 'Gagal menyimpan file ke lokasi tujuan.' };
  }
}
