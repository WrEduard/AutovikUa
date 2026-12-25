/**
 * Platform adapter layer so core services & Zustand store stay free of
 * browser-only globals (localStorage, window, document, signInWithPopup)
 * when extracted into packages/core for Web + React Native (Expo).
 */

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PlatformAdapter {
  storage: StorageAdapter;
  applyTheme: (theme: 'light' | 'dark') => void;
  signInWithGoogle: () => Promise<void>;
  getHostLabel: () => string;
}

export function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

let activePlatform: PlatformAdapter = {
  storage: createMemoryStorage(),
  applyTheme: () => {
    // No-op on non-DOM platforms until configured
  },
  signInWithGoogle: async () => {
    throw new Error('Platform Google Sign-In adapter is not configured.');
  },
  getHostLabel: () => 'app',
};

export function configurePlatform(adapter: Partial<PlatformAdapter>): void {
  activePlatform = { ...activePlatform, ...adapter };
}

export function getPlatform(): PlatformAdapter {
  return activePlatform;
}

export function getStorage(): StorageAdapter {
  return activePlatform.storage;
}
