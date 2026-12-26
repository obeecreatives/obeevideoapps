import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { AspectRatio, ProjectThemePreset } from '../types/editor';
import type { PersistedProjectData } from '../utils/projectStorage';

// Blueprint-synchronized validation constants (verbatim match with firebase-blueprint.json & firestore.rules)
export const MAX_ID_LENGTH = 128;
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const MAX_TITLE_LENGTH = 120;
export const MAX_EMAIL_LENGTH = 160;
export const MAX_DISPLAY_NAME_LENGTH = 120;
export const MAX_PHOTO_URL_LENGTH = 512;
export const MAX_THEME_LENGTH = 64;
export const MAX_DEVICE_LABEL_LENGTH = 120;
export const VALID_ASPECT_RATIOS: AspectRatio[] = ['16:9', '9:16', '1:1', '4:5'];
const MAX_INLINE_DATA_URI_CHARS = 18_000;

export interface CloudProjectRecord {
  id: string;
  ownerId: string;
  ownerEmail: string;
  title: string;
  aspectRatio: AspectRatio;
  duration: number;
  projectTheme: ProjectThemePreset;
  version: number;
  lastEditedByDevice: string;
  clipsCount: number;
  captionsCount: number;
  brollsCount: number;
  hasLocalMedia: boolean;
  payload: PersistedProjectData;
  createdAtMs: number;
  updatedAtMs: number;
}

export type SaveCloudProjectResult =
  | {
      status: 'saved';
      project: CloudProjectRecord;
    }
  | {
      status: 'conflict';
      remoteVersion: number;
      remoteDevice: string;
      remoteUpdatedAtMs: number;
    };

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  let os = 'Perangkat';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return `${browser} · ${os}`.slice(0, MAX_DEVICE_LABEL_LENGTH);
}

export function generateCloudProjectId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `proj_${Date.now()}_${rand}`.slice(0, MAX_ID_LENGTH);
}

function sanitizeString(value: string | null | undefined, maxLen: number, fallback: string): string {
  const trimmed = (value || '').trim();
  const safe = trimmed.length > 0 ? trimmed : fallback;
  return safe.slice(0, maxLen);
}

function sanitizeAspectRatio(ratio: AspectRatio | string | undefined): AspectRatio {
  if (ratio && VALID_ASPECT_RATIOS.includes(ratio as AspectRatio)) {
    return ratio as AspectRatio;
  }
  return '16:9';
}

function stripUndefinedDeep<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      return 0 as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  Object.entries(value as Record<string, unknown>).forEach(([key, val]) => {
    if (val !== undefined) {
      clean[key] = stripUndefinedDeep(val);
    }
  });
  return clean as T;
}

/**
 * Prepares a compact, Firestore-safe native map payload:
 * - Strips ephemeral blob: URLs (local files stay in IndexedDB and relink via mediaId)
 * - Strips large base64 data: URIs so documents stay strictly well under Firestore's 1 MiB limit
 * - Strips all `undefined` values recursively (Firestore forbids undefined)
 */
export function prepareCloudPayload(data: PersistedProjectData): {
  payload: PersistedProjectData;
  hasLocalMedia: boolean;
} {
  let hasLocalMedia = false;

  const sanitizeMediaUrl = (url: string | undefined): string => {
    if (!url) return '';
    if (url.startsWith('blob:')) return '';
    if (url.startsWith('data:') && url.length > MAX_INLINE_DATA_URI_CHARS) return '';
    return url.slice(0, 2048);
  };

  const videoClips = (data.videoClips || []).slice(0, 500).map((clip) => {
    if (clip.mediaId || clip.sourceUrl?.startsWith('blob:')) {
      hasLocalMedia = true;
    }
    return {
      ...clip,
      sourceUrl: sanitizeMediaUrl(clip.sourceUrl),
    };
  });

  const overlayVideoTracks = (data.overlayVideoTracks || []).slice(0, 8).map((track) => ({
    ...track,
    clips: (track.clips || []).slice(0, 200).map((clip) => {
      if (clip.mediaId || clip.sourceUrl?.startsWith('blob:')) {
        hasLocalMedia = true;
      }
      return {
        ...clip,
        sourceUrl: sanitizeMediaUrl(clip.sourceUrl),
      };
    }),
  }));

  const brolls = (data.brolls || []).slice(0, 500).map((b) => {
    if (b.mediaId || b.url?.startsWith('blob:')) {
      hasLocalMedia = true;
    }
    const mg = b.motionGraphic
      ? {
          ...b.motionGraphic,
          imageUrl: b.motionGraphic.imageUrl
            ? sanitizeMediaUrl(b.motionGraphic.imageUrl) || undefined
            : undefined,
        }
      : undefined;
    return {
      ...b,
      url: sanitizeMediaUrl(b.url),
      motionGraphic: mg,
    };
  });

  const bgmTrack = data.bgmTrack
    ? {
        ...data.bgmTrack,
        url: sanitizeMediaUrl(data.bgmTrack.url),
      }
    : null;
  if (bgmTrack?.mediaId || data.bgmTrack?.url?.startsWith('blob:')) {
    hasLocalMedia = true;
  }

  const narratorTrack = data.narratorTrack
    ? {
        ...data.narratorTrack,
        url: sanitizeMediaUrl(data.narratorTrack.url),
        sourceText: (data.narratorTrack.sourceText || '').slice(0, 8_000),
      }
    : null;
  if (narratorTrack?.mediaId || data.narratorTrack?.url?.startsWith('blob:')) {
    hasLocalMedia = true;
  }

  const explainerProject = data.explainerProject
    ? {
        ...data.explainerProject,
        audioUrl: sanitizeMediaUrl(data.explainerProject.audioUrl),
      }
    : null;
  if (data.explainerAudioMediaId || data.explainerProject?.audioUrl?.startsWith('blob:')) {
    hasLocalMedia = true;
  }

  const sanitized: PersistedProjectData = {
    currentProject: {
      ...data.currentProject,
      videoUrl: sanitizeMediaUrl(data.currentProject.videoUrl),
    },
    aspectRatio: sanitizeAspectRatio(data.aspectRatio),
    duration: Math.max(0, Math.min(86400, Number(data.duration) || 0)),
    previewQuality: data.previewQuality || 'draft',
    layoutSettings: data.layoutSettings,
    filterSettings: data.filterSettings,
    projectTheme: data.projectTheme || 'viral-retention',
    videoClips,
    overlayVideoTracks,
    captions: (data.captions || []).slice(0, 2000),
    brolls,
    scripts: (data.scripts || []).slice(0, 500),
    stickers: (data.stickers || []).slice(0, 200),
    zoomKeyframes: (data.zoomKeyframes || []).slice(0, 200),
    audioDucking: Boolean(data.audioDucking),
    bgmTrack,
    narratorTrack,
    explainerProject,
    explainerAudioMediaId: data.explainerAudioMediaId,
    rawTranscript: (data.rawTranscript || '').slice(0, 40_000),
    transcriptSpan: data.transcriptSpan || null,
    trackVisibility: data.trackVisibility,
  };

  return {
    payload: stripUndefinedDeep(sanitized),
    hasLocalMedia,
  };
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function mapDocToCloudProject(id: string, raw: Record<string, unknown>): CloudProjectRecord {
  return {
    id,
    ownerId: String(raw.ownerId || ''),
    ownerEmail: String(raw.ownerEmail || ''),
    title: String(raw.title || 'Proyek Tanpa Judul'),
    aspectRatio: sanitizeAspectRatio(raw.aspectRatio as AspectRatio),
    duration: Number(raw.duration) || 0,
    projectTheme: (raw.projectTheme as ProjectThemePreset) || 'viral-retention',
    version: Math.max(1, Number(raw.version) || 1),
    lastEditedByDevice: String(raw.lastEditedByDevice || 'Web Browser'),
    clipsCount: Number(raw.clipsCount) || 0,
    captionsCount: Number(raw.captionsCount) || 0,
    brollsCount: Number(raw.brollsCount) || 0,
    hasLocalMedia: Boolean(raw.hasLocalMedia),
    payload: raw.payload as PersistedProjectData,
    createdAtMs: timestampToMs(raw.createdAt),
    updatedAtMs: timestampToMs(raw.updatedAt),
  };
}

/**
 * Syncs private user profile at `/users/{uid}` on Google Sign-In.
 */
export async function upsertUserProfile(user: User): Promise<void> {
  if (!user?.uid || !user.email || !ID_PATTERN.test(user.uid)) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = sanitizeString(user.displayName, MAX_DISPLAY_NAME_LENGTH, user.email.split('@')[0] || 'Kreator');
  const email = sanitizeString(user.email, MAX_EMAIL_LENGTH, user.email);
  const photoURL = (user.photoURL || '').slice(0, MAX_PHOTO_URL_LENGTH);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Lists up to 40 isolated cloud projects belonging strictly to `uid`, sorted newest-first.
 */
export async function listUserCloudProjects(uid: string): Promise<CloudProjectRecord[]> {
  if (!uid || !ID_PATTERN.test(uid)) return [];
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    const list: CloudProjectRecord[] = snap.docs.map((d) =>
      mapDocToCloudProject(d.id, d.data() as Record<string, unknown>)
    );
    list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Loads a single cloud project by ID (strictly verified as owned by current user by Firestore rules).
 */
export async function getCloudProjectById(projectId: string): Promise<CloudProjectRecord | null> {
  if (!projectId || !ID_PATTERN.test(projectId)) return null;
  const path = `projects/${projectId}`;
  try {
    const snap = await getDoc(doc(db, 'projects', projectId));
    if (!snap.exists()) return null;
    return mapDocToCloudProject(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Creates a brand-new isolated cloud project document (version 1).
 */
export async function createCloudProject(
  user: User,
  title: string,
  data: PersistedProjectData,
  forcedId?: string
): Promise<CloudProjectRecord> {
  const id = forcedId && ID_PATTERN.test(forcedId) ? forcedId.slice(0, MAX_ID_LENGTH) : generateCloudProjectId();
  const path = `projects/${id}`;
  const safeTitle = sanitizeString(title, MAX_TITLE_LENGTH, 'Proyek Tanpa Judul');
  const safeEmail = sanitizeString(user.email, MAX_EMAIL_LENGTH, 'user@obeemotion.app');
  const safeTheme = sanitizeString(data.projectTheme, MAX_THEME_LENGTH, 'viral-retention') as ProjectThemePreset;
  const safeAspect = sanitizeAspectRatio(data.aspectRatio);
  const safeDuration = Math.max(0, Math.min(86400, Number(data.duration) || 0));
  const deviceLabel = getDeviceLabel();
  const { payload, hasLocalMedia } = prepareCloudPayload({
    ...data,
    currentProject: {
      ...data.currentProject,
      title: safeTitle,
    },
  });

  const clipsCount = Math.min(500, payload.videoClips.length);
  const captionsCount = Math.min(2000, payload.captions.length);
  const brollsCount = Math.min(500, payload.brolls.length);

  try {
    await setDoc(doc(db, 'projects', id), {
      id,
      ownerId: user.uid,
      ownerEmail: safeEmail,
      title: safeTitle,
      aspectRatio: safeAspect,
      duration: safeDuration,
      projectTheme: safeTheme,
      version: 1,
      lastEditedByDevice: deviceLabel,
      clipsCount,
      captionsCount,
      brollsCount,
      hasLocalMedia,
      payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const now = Date.now();
    return {
      id,
      ownerId: user.uid,
      ownerEmail: safeEmail,
      title: safeTitle,
      aspectRatio: safeAspect,
      duration: safeDuration,
      projectTheme: safeTheme,
      version: 1,
      lastEditedByDevice: deviceLabel,
      clipsCount,
      captionsCount,
      brollsCount,
      hasLocalMedia,
      payload,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Updates an existing cloud project with optimistic version conflict detection.
 * If another device saved a newer version first, returns `{ status: 'conflict', ... }`
 * unless `forceOverwrite` is explicitly passed.
 */
export async function saveCloudProject(
  user: User,
  projectId: string,
  expectedVersion: number,
  title: string,
  data: PersistedProjectData,
  forceOverwrite = false
): Promise<SaveCloudProjectResult> {
  if (!ID_PATTERN.test(projectId)) {
    throw new Error('ID proyek cloud tidak valid.');
  }
  const path = `projects/${projectId}`;
  const ref = doc(db, 'projects', projectId);

  try {
    const currentSnap = await getDoc(ref);
    if (!currentSnap.exists()) {
      const created = await createCloudProject(user, title, data, projectId);
      return { status: 'saved', project: created };
    }

    const existingData = currentSnap.data() as Record<string, unknown>;
    const remoteVersion = Math.max(1, Number(existingData.version) || 1);

    if (!forceOverwrite && remoteVersion > expectedVersion) {
      return {
        status: 'conflict',
        remoteVersion,
        remoteDevice: String(existingData.lastEditedByDevice || 'Perangkat Lain'),
        remoteUpdatedAtMs: timestampToMs(existingData.updatedAt),
      };
    }

    const nextVersion = remoteVersion + 1;
    const safeTitle = sanitizeString(title, MAX_TITLE_LENGTH, 'Proyek Tanpa Judul');
    const safeTheme = sanitizeString(data.projectTheme, MAX_THEME_LENGTH, 'viral-retention') as ProjectThemePreset;
    const safeAspect = sanitizeAspectRatio(data.aspectRatio);
    const safeDuration = Math.max(0, Math.min(86400, Number(data.duration) || 0));
    const deviceLabel = getDeviceLabel();
    const { payload, hasLocalMedia } = prepareCloudPayload({
      ...data,
      currentProject: {
        ...data.currentProject,
        title: safeTitle,
      },
    });

    const clipsCount = Math.min(500, payload.videoClips.length);
    const captionsCount = Math.min(2000, payload.captions.length);
    const brollsCount = Math.min(500, payload.brolls.length);

    await updateDoc(ref, {
      title: safeTitle,
      aspectRatio: safeAspect,
      duration: safeDuration,
      projectTheme: safeTheme,
      version: nextVersion,
      lastEditedByDevice: deviceLabel,
      clipsCount,
      captionsCount,
      brollsCount,
      hasLocalMedia,
      payload,
      updatedAt: serverTimestamp(),
    });

    const now = Date.now();
    return {
      status: 'saved',
      project: {
        id: projectId,
        ownerId: user.uid,
        ownerEmail: sanitizeString(user.email, MAX_EMAIL_LENGTH, 'user@obeemotion.app'),
        title: safeTitle,
        aspectRatio: safeAspect,
        duration: safeDuration,
        projectTheme: safeTheme,
        version: nextVersion,
        lastEditedByDevice: deviceLabel,
        clipsCount,
        captionsCount,
        brollsCount,
        hasLocalMedia,
        payload,
        createdAtMs: timestampToMs(existingData.createdAt),
        updatedAtMs: now,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Renames a cloud project safely (increments version monotonically).
 */
export async function renameCloudProject(
  projectId: string,
  newTitle: string
): Promise<{ title: string; version: number }> {
  const path = `projects/${projectId}`;
  const ref = doc(db, 'projects', projectId);
  const safeTitle = sanitizeString(newTitle, MAX_TITLE_LENGTH, 'Proyek Tanpa Judul');

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Proyek cloud tidak ditemukan.');
    }
    const existingData = snap.data() as Record<string, unknown>;
    const nextVersion = Math.max(1, Number(existingData.version) || 1) + 1;

    await updateDoc(ref, {
      title: safeTitle,
      version: nextVersion,
      lastEditedByDevice: getDeviceLabel(),
      updatedAt: serverTimestamp(),
    });

    return { title: safeTitle, version: nextVersion };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Deletes an isolated cloud project owned by the current user.
 */
export async function deleteCloudProject(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
