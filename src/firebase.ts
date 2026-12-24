import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db: Firestore = (() => {
  try {
    return initializeFirestore(
      app,
      { experimentalForceLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
})();
export const auth = getAuth(app);
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface ParsedAuthError {
  code: string;
  message: string;
  unauthorizedDomain?: string;
  consoleAuthSettingsUrl?: string;
  ignored?: boolean;
}

export function parseFirebaseAuthError(error: unknown): ParsedAuthError {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code || '';
  const rawMessage = errObj?.message || String(error || '');
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : '';
  const consoleAuthSettingsUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`;

  if (code === 'auth/popup-closed-by-user' || rawMessage.includes('popup-closed-by-user')) {
    return {
      code: 'auth/popup-closed-by-user',
      message: '',
      ignored: true,
    };
  }

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('unauthorized-domain')) {
    return {
      code: 'auth/unauthorized-domain',
      message: `Domain "${hostname || 'aplikasi ini'}" belum diizinkan di Firebase Authentication. Tambahkan domain ini ke Authorized domains di Firebase Console agar login Google bisa terbuka.`,
      unauthorizedDomain: hostname,
      consoleAuthSettingsUrl,
    };
  }

  if (code === 'auth/popup-blocked' || rawMessage.includes('popup-blocked')) {
    return {
      code: 'auth/popup-blocked',
      message:
        'Pop-up login diblokir oleh browser. Klik ikon blokir pop-up di bilah alamat browser lalu pilih "Selalu izinkan pop-up" dan coba lagi.',
    };
  }

  if (code === 'auth/cancelled-popup-request' || rawMessage.includes('cancelled-popup-request')) {
    return {
      code: 'auth/cancelled-popup-request',
      message: 'Permintaan login sebelumnya masih terbuka atau dibatalkan. Klik Masuk dengan Google sekali lagi.',
    };
  }

  if (code === 'auth/operation-not-allowed' || rawMessage.includes('operation-not-allowed')) {
    return {
      code: 'auth/operation-not-allowed',
      message:
        'Provider Login Google belum diaktifkan di Firebase Console (Authentication → Sign-in method → Google).',
      consoleAuthSettingsUrl,
    };
  }

  if (code === 'auth/network-request-failed' || rawMessage.includes('network-request-failed')) {
    return {
      code: 'auth/network-request-failed',
      message: 'Tidak dapat terhubung ke server Google. Periksa koneksi internet kamu lalu coba lagi.',
    };
  }

  if (code === 'auth/internal-error' || rawMessage.includes('internal-error')) {
    return {
      code: 'auth/internal-error',
      message: `Terjadi kendala saat membuka jendela login Google (${code || 'internal-error'}). Pastikan cookie pihak ketiga / pop-up tidak diblokir browser, dan domain "${hostname}" sudah terdaftar di Firebase Authorized domains.`,
      unauthorizedDomain: hostname,
      consoleAuthSettingsUrl,
    };
  }

  return {
    code: code || 'auth/unknown',
    message: `Gagal masuk dengan Google (${code || rawMessage.slice(0, 80)}). Pastikan pop-up diizinkan dan domain sudah terdaftar di Firebase.`,
    unauthorizedDomain: hostname || undefined,
    consoleAuthSettingsUrl,
  };
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export async function signInWithGoogle(): Promise<User> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // fallback if persistence is restricted in private browsing
  }
  const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}
