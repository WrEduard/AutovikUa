import { FirebaseApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  inMemoryPersistence,
  initializeAuth,
  signInWithPopup,
} from 'firebase/auth';
import {
  StorageAdapter,
  configurePlatform,
  createMemoryStorage,
  initFirebase,
} from '@autovikua/core';
import defaultFirebaseConfig from '../../../firebase-applet-config.json';

function readEnv(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

const firebaseConfig = {
  apiKey: readEnv(import.meta.env.VITE_FIREBASE_API_KEY, defaultFirebaseConfig.apiKey),
  authDomain: readEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, defaultFirebaseConfig.authDomain),
  projectId: readEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID, defaultFirebaseConfig.projectId),
  storageBucket: readEnv(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    defaultFirebaseConfig.storageBucket
  ),
  messagingSenderId: readEnv(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    defaultFirebaseConfig.messagingSenderId
  ),
  appId: readEnv(import.meta.env.VITE_FIREBASE_APP_ID, defaultFirebaseConfig.appId),
  measurementId: readEnv(
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
    defaultFirebaseConfig.measurementId
  ),
};

const firestoreDatabaseId = readEnv(
  import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID,
  defaultFirebaseConfig.firestoreDatabaseId
);

function createWebStorage(): StorageAdapter {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createMemoryStorage();
  }
  return {
    getItem: (key) => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Storage quota exceeded or disabled
      }
    },
    removeItem: (key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore
      }
    },
  };
}

function createWebAuth(firebaseApp: FirebaseApp): Auth {
  try {
    // Use localStorage + in-memory persistence instead of IndexedDB to avoid
    // auth/internal-error DB_TIMEOUT inside iframes and locked browser tabs.
    return initializeAuth(firebaseApp, {
      persistence: [browserLocalPersistence, inMemoryPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(firebaseApp);
  }
}

// Initialize Firebase & register web platform adapter before store evaluates
const { auth } = initFirebase(firebaseConfig, firestoreDatabaseId || undefined, createWebAuth);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

configurePlatform({
  storage: createWebStorage(),
  applyTheme: (theme) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  },
  signInWithGoogle: async () => {
    await signInWithPopup(auth, googleProvider);
  },
  getHostLabel: () => (typeof window !== 'undefined' ? window.location.hostname : 'web'),
});
