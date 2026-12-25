import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp } from 'firebase/app';
import { Auth, getAuth, inMemoryPersistence, initializeAuth } from 'firebase/auth';
import {
  AppData,
  DEFAULT_STATIONS,
  StorageAdapter,
  configurePlatform,
  initFirebase,
  syncQueue,
  useAppStore,
} from '@autovikua/core';

const STORAGE_PREFIX = 'autovikua_';
const DATA_KEY = 'autovikua_data_v1';
const THEME_KEY = 'autovikua_theme';
const SYNC_PAUSED_KEY = 'autovikua_sync_paused';

// Synchronous write-through memory cache backed by AsyncStorage so @autovikua/core stays 100% sync.
const cache = new Map<string, string>();
let hydrated = false;

const mobileStorage: StorageAdapter = {
  getItem: (key) => cache.get(key) ?? null,
  setItem: (key, value) => {
    cache.set(key, value);
    void AsyncStorage.setItem(key, value).catch(() => {
      // ignore persistence failure in restricted environments
    });
  },
  removeItem: (key) => {
    cache.delete(key);
    void AsyncStorage.removeItem(key).catch(() => {
      // ignore
    });
  },
};

export async function hydrateMobileStorage(): Promise<void> {
  if (hydrated) return;
  try {
    const keys = await AsyncStorage.getAllKeys();
    const appKeys = keys.filter((k) => k.startsWith(STORAGE_PREFIX));
    if (appKeys.length > 0) {
      const pairs = await AsyncStorage.multiGet(appKeys);
      for (const [k, v] of pairs) {
        if (v !== null) cache.set(k, v);
      }
    }

    // Re-apply persisted local data/theme/pause state into Zustand before Auth listener attaches
    const rawData = cache.get(DATA_KEY);
    const savedTheme = cache.get(THEME_KEY);
    const savedPaused = cache.get(SYNC_PAUSED_KEY) === 'true';

    const patch: Partial<{
      data: AppData;
      theme: 'light' | 'dark';
      syncPaused: boolean;
    }> = {};

    if (rawData) {
      const parsed = JSON.parse(rawData) as AppData;
      if (parsed && Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0) {
        const stations =
          Array.isArray(parsed.stations) && parsed.stations.length > 0
            ? [...parsed.stations]
            : [...DEFAULT_STATIONS];
        const ukrnaftaPreset = DEFAULT_STATIONS.find((s) => s.id === 'ukrnafta');
        if (ukrnaftaPreset && !stations.some((s) => s.id === 'ukrnafta')) {
          const customIdx = stations.findIndex((s) => s.id === 'custom');
          if (customIdx >= 0) stations.splice(customIdx, 0, ukrnaftaPreset);
          else stations.push(ukrnaftaPreset);
        }
        patch.data = { ...parsed, stations };
      }
    }

    if (savedTheme === 'dark' || savedTheme === 'light') {
      patch.theme = savedTheme;
    }

    if (savedPaused) {
      patch.syncPaused = true;
      syncQueue.setPaused(true);
    }

    if (Object.keys(patch).length > 0) {
      useAppStore.setState(patch);
    }
  } catch {
    // Keep seed data if AsyncStorage is unavailable or corrupted
  } finally {
    hydrated = true;
  }
}

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID ?? '',
};

const firestoreDatabaseId = process.env.EXPO_PUBLIC_FIREBASE_FIRESTORE_DATABASE_ID || undefined;
export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

function createMobileAuth(firebaseApp: FirebaseApp): Auth {
  try {
    // Dynamic lookup keeps TypeScript green across both RN and Web firebase/auth exports
    const authModule = require('firebase/auth') as {
      getReactNativePersistence?: (storage: typeof AsyncStorage) => unknown;
    };
    const rnPersistence = authModule.getReactNativePersistence?.(AsyncStorage);
    if (rnPersistence) {
      return initializeAuth(firebaseApp, {
        persistence: rnPersistence as Parameters<typeof initializeAuth>[1]['persistence'],
      });
    }
    return initializeAuth(firebaseApp, {
      persistence: inMemoryPersistence,
    });
  } catch {
    return getAuth(firebaseApp);
  }
}

if (isFirebaseConfigured) {
  initFirebase(firebaseConfig, firestoreDatabaseId, createMobileAuth);
}

configurePlatform({
  storage: mobileStorage,
  applyTheme: () => {
    // StatusBar and palette react directly to useAppStore((s) => s.theme)
  },
  signInWithGoogle: async () => {
    if (!isFirebaseConfigured) {
      throw new Error('Заповніть змінні EXPO_PUBLIC_FIREBASE_* у apps/mobile/.env');
    }
    throw new Error(
      'Підключіть @react-native-google-signin/google-signin або expo-auth-session у apps/mobile/src/bootstrap.mobile.ts'
    );
  },
  getHostLabel: () => 'mobile',
});
