import { CharacterPhotoAngle, CharacterReferencePhotos } from '../types/character';

const CHAR_PHOTO_DB_NAME = 'obeeMotion_character_refs_db';
const CHAR_PHOTO_DB_VERSION = 1;
const CHAR_PHOTO_STORE = 'characterPhotos';
const MAX_RAW_PHOTO_BYTES = 15 * 1024 * 1024; // 15 MB

interface StoredCharacterPhotoRecord {
  key: string; // `${characterId}::${angle}`
  characterId: string;
  angle: CharacterPhotoAngle;
  dataUrl: string;
  savedAt: number;
}

let photoDbPromise: Promise<IDBDatabase> | null = null;

function openCharacterPhotoDb(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.reject(new Error('IndexedDB tidak tersedia di browser ini.'));
  }
  if (photoDbPromise) return photoDbPromise;

  photoDbPromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(CHAR_PHOTO_DB_NAME, CHAR_PHOTO_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CHAR_PHOTO_STORE)) {
        db.createObjectStore(CHAR_PHOTO_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        photoDbPromise = null;
      };
      db.onclose = () => {
        photoDbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      photoDbPromise = null;
      reject(request.error || new Error('Gagal membuka penyimpanan foto karakter.'));
    };

    request.onblocked = () => {
      photoDbPromise = null;
      reject(new Error('Penyimpanan foto karakter sedang digunakan tab lain.'));
    };
  });

  return photoDbPromise;
}

function makePhotoKey(characterId: string, angle: CharacterPhotoAngle): string {
  return `${characterId}::${angle}`;
}

export async function saveCharacterPhoto(
  characterId: string,
  angle: CharacterPhotoAngle,
  dataUrl: string
): Promise<boolean> {
  try {
    const db = await openCharacterPhotoDb();
    const record: StoredCharacterPhotoRecord = {
      key: makePhotoKey(characterId, angle),
      characterId,
      angle,
      dataUrl,
      savedAt: Date.now(),
    };
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(CHAR_PHOTO_STORE, 'readwrite');
      tx.objectStore(CHAR_PHOTO_STORE).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Gagal menyimpan foto referensi karakter:', err);
    return false;
  }
}

export async function saveCharacterPhotosBatch(
  characterId: string,
  photos: CharacterReferencePhotos
): Promise<void> {
  const angles: CharacterPhotoAngle[] = ['front', 'left', 'right'];
  for (const angle of angles) {
    const dataUrl = photos[angle];
    if (dataUrl) {
      await saveCharacterPhoto(characterId, angle, dataUrl);
    } else {
      await deleteCharacterPhoto(characterId, angle);
    }
  }
}

export async function loadCharacterPhotos(
  characterId: string
): Promise<CharacterReferencePhotos> {
  const result: CharacterReferencePhotos = {};
  if (!characterId) return result;

  try {
    const db = await openCharacterPhotoDb();
    const angles: CharacterPhotoAngle[] = ['front', 'left', 'right'];
    await Promise.all(
      angles.map(
        (angle) =>
          new Promise<void>((resolve) => {
            const tx = db.transaction(CHAR_PHOTO_STORE, 'readonly');
            const req = tx.objectStore(CHAR_PHOTO_STORE).get(makePhotoKey(characterId, angle));
            req.onsuccess = () => {
              const rec = req.result as StoredCharacterPhotoRecord | undefined;
              if (rec?.dataUrl) {
                result[angle] = rec.dataUrl;
              }
              resolve();
            };
            req.onerror = () => resolve();
          })
      )
    );
  } catch (err) {
    console.warn('Gagal memuat foto referensi karakter:', err);
  }
  return result;
}

export async function deleteCharacterPhoto(
  characterId: string,
  angle: CharacterPhotoAngle
): Promise<void> {
  try {
    const db = await openCharacterPhotoDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CHAR_PHOTO_STORE, 'readwrite');
      tx.objectStore(CHAR_PHOTO_STORE).delete(makePhotoKey(characterId, angle));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function deleteAllCharacterPhotos(characterId: string): Promise<void> {
  const angles: CharacterPhotoAngle[] = ['front', 'left', 'right'];
  await Promise.all(angles.map((angle) => deleteCharacterPhoto(characterId, angle)));
}

export async function cloneCharacterPhotos(
  sourceCharacterId: string,
  targetCharacterId: string
): Promise<CharacterReferencePhotos> {
  const photos = await loadCharacterPhotos(sourceCharacterId);
  await saveCharacterPhotosBatch(targetCharacterId, photos);
  return photos;
}

export function extractBase64FromDataUrl(dataUrl: string): {
  mimeType: string;
  dataBase64: string;
} | null {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    (dataUrl || '').trim()
  );
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const dataBase64 = match[2].replace(/\s+/g, '');
  return { mimeType, dataBase64 };
}

/**
 * Resize and compress uploaded reference photo to clean JPEG (max 960px) so facial features
 * stay sharp for Gemini Vision DNA extraction while keeping IndexedDB footprint light (~80-160 KB).
 */
export async function compressCharacterPhotoFile(
  file: File,
  maxDim = 960,
  quality = 0.86
): Promise<string> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Format file harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > MAX_RAW_PHOTO_BYTES) {
    throw new Error('Ukuran foto maksimal 15 MB per file.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gambar gagal dibaca. Coba file JPG/PNG lain.'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width || 512;
    const srcH = img.naturalHeight || img.height || 512;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia untuk memproses gambar.');
    }
    ctx.fillStyle = '#111318';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.drawImage(img, 0, 0, dstW, dstH);

    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Render a clean side-by-side Character Reference Sheet JPEG (Front | Left | Right)
 * ready to upload into Google Flow ("Ingredients to Video") or Gemini image generation.
 */
export async function downloadCharacterReferenceSheet(params: {
  characterName: string;
  brandName?: string;
  photos: CharacterReferencePhotos;
}): Promise<boolean> {
  const entries: Array<{ angle: CharacterPhotoAngle; label: string; dataUrl: string }> = [];
  if (params.photos.front) {
    entries.push({ angle: 'front', label: 'TAMPAK DEPAN', dataUrl: params.photos.front });
  }
  if (params.photos.left) {
    entries.push({ angle: 'left', label: 'SAMPING KIRI', dataUrl: params.photos.left });
  }
  if (params.photos.right) {
    entries.push({ angle: 'right', label: 'SAMPING KANAN', dataUrl: params.photos.right });
  }

  if (entries.length === 0) return false;

  const loadedImgs = await Promise.all(
    entries.map(
      (entry) =>
        new Promise<{ label: string; img: HTMLImageElement }>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve({ label: entry.label, img });
          img.onerror = () => reject(new Error('Gagal memuat gambar referensi.'));
          img.src = entry.dataUrl;
        })
    )
  );

  const cellW = 540;
  const cellH = 680;
  const pad = 28;
  const headerH = 74;
  const footerLabelH = 38;
  const totalW = pad * (loadedImgs.length + 1) + cellW * loadedImgs.length;
  const totalH = headerH + cellH + footerLabelH + pad;

  const canvas = document.createElement('canvas');
  canvas.width = totalW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Clean neutral dark studio sheet background
  ctx.fillStyle = '#0f1117';
  ctx.fillRect(0, 0, totalW, totalH);

  // Header
  ctx.fillStyle = '#f4f4f5';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `CHARACTER REFERENCE SHEET — ${(params.characterName || 'Host').toUpperCase()}`,
    pad,
    38
  );
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${params.brandName || 'obeeMotion'} • ${loadedImgs.length} Sudut Referensi Wajah`,
    pad,
    60
  );

  loadedImgs.forEach((item, idx) => {
    const x = pad + idx * (cellW + pad);
    const y = headerH;

    // Frame container
    ctx.fillStyle = '#181b24';
    ctx.fillRect(x, y, cellW, cellH);

    // Cover-fit image nicely centered (biased slightly upper for faces)
    const srcW = item.img.naturalWidth || item.img.width;
    const srcH = item.img.naturalHeight || item.img.height;
    const scale = Math.max(cellW / srcW, cellH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const drawX = x + (cellW - drawW) / 2;
    const drawY = y + (cellH - drawH) * 0.35;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cellW, cellH);
    ctx.clip();
    ctx.drawImage(item.img, drawX, drawY, drawW, drawH);
    ctx.restore();

    ctx.strokeStyle = '#2c3242';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cellW, cellH);

    // Angle caption below photo
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.label, x + cellW / 2, y + cellH + 26);
    ctx.textAlign = 'left';
  });

  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const safeName = (params.characterName || 'character')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `character-sheet-${safeName || 'host'}.jpg`;
  a.click();
  return true;
}
