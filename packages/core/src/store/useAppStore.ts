import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { create } from 'zustand';
import { DEFAULT_STATIONS, createSeedData } from '../data/seed';
import { auth } from '../lib/firebase';
import { getPlatform, getStorage } from '../lib/platform';
import {
  DeltaBatch,
  UserSettingsDoc,
  checkUserCloudInitialized,
  queueDeleteRefuel,
  queueDeleteService,
  queueDeleteStation,
  queueDeleteVehicle,
  queueSaveSettings,
  queueUpsertRefuel,
  queueUpsertService,
  queueUpsertStation,
  queueUpsertVehicle,
  resetSyncCursors,
  subscribeUserWorkspaceDelta,
  uploadFullWorkspace,
} from '../services/firestoreSync';
import { SYNC_DEBOUNCE_MS, syncQueue } from '../services/syncQueue';
import {
  AppData,
  AppTab,
  CalcMode,
  CostBase,
  FuelConfig,
  FuelType,
  HorizonKey,
  RefuelEntry,
  ServiceEntry,
  StationPreset,
  Vehicle,
} from '../types';

const STORAGE_KEY = 'autovikua_data_v1';
const THEME_KEY = 'autovikua_theme';
const SYNC_PAUSED_KEY = 'autovikua_sync_paused';
const LAST_SYNCED_UID_KEY = 'autovikua_last_synced_uid';

export type QuickAddMode = 'refuel' | 'service';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'info' | 'error';
}

function loadInitialData(): AppData {
  try {
    const raw = getStorage().getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed && Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0) {
        const stations = Array.isArray(parsed.stations) && parsed.stations.length > 0
          ? [...parsed.stations]
          : [...DEFAULT_STATIONS];
        const ukrnaftaPreset = DEFAULT_STATIONS.find((s) => s.id === 'ukrnafta');
        if (ukrnaftaPreset && !stations.some((s) => s.id === 'ukrnafta')) {
          const customIdx = stations.findIndex((s) => s.id === 'custom');
          if (customIdx >= 0) {
            stations.splice(customIdx, 0, ukrnaftaPreset);
          } else {
            stations.push(ukrnaftaPreset);
          }
        }
        return { ...parsed, stations };
      }
    }
  } catch {
    // Fallback to seed data if storage is empty or malformed
  }
  return createSeedData();
}

function loadInitialTheme(): 'light' | 'dark' {
  try {
    const saved = getStorage().getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

function loadInitialSyncPaused(): boolean {
  try {
    return getStorage().getItem(SYNC_PAUSED_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveLocalData(data: AppData): void {
  try {
    getStorage().setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage quota exceeded or disabled
  }
}

function getLastSyncedUid(): string | null {
  try {
    return getStorage().getItem(LAST_SYNCED_UID_KEY);
  } catch {
    return null;
  }
}

function setLastSyncedUid(uid: string): void {
  try {
    getStorage().setItem(LAST_SYNCED_UID_KEY, uid);
  } catch {
    // ignore
  }
}

function hasSavedLocalData(): boolean {
  try {
    return Boolean(getStorage().getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

function applyThemeDom(theme: 'light' | 'dark'): void {
  getPlatform().applyTheme(theme);
  try {
    getStorage().setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

function applyStationToVehicle(vehicle: Vehicle, station: StationPreset): Vehicle {
  const updateOne = (type: FuelType): FuelConfig => ({
    ...vehicle.fuels[type],
    instantDiscount: station.instantDiscount[type],
    percentDiscount: station.percentDiscount,
    cashbackPercent: station.cashbackPercent,
    monthlyLimitLiters: station.monthlyLimitLiters,
    useInstantDiscount: station.instantDiscount[type] > 0,
    usePercentDiscount: station.percentDiscount > 0,
    useCashback: station.cashbackPercent > 0,
  });
  return {
    ...vehicle,
    fuels: {
      lpg: updateOne('lpg'),
      petrol: updateOne('petrol'),
      diesel: updateOne('diesel'),
    },
  };
}

function extractSettings(data: AppData, theme: 'light' | 'dark'): UserSettingsDoc {
  return {
    activeVehicleId: data.activeVehicleId,
    activeStationId: data.activeStationId,
    activeFuelForStationBadge: data.activeFuelForStationBadge,
    calcMode: data.calcMode,
    horizon: data.horizon,
    customKm: data.customKm,
    costBase: data.costBase,
    sensitivityPct: data.sensitivityPct,
    includeWarmupInLpg: data.includeWarmupInLpg,
    theme,
  };
}

function mergeDelta<T extends { id: string }>(
  existing: T[],
  delta: DeltaBatch<T>,
  sortFn?: (a: T, b: T) => number
): T[] {
  const deletedSet = new Set(delta.deletedIds);
  const map = new Map<string, T>();
  for (const item of existing) {
    if (!deletedSet.has(item.id)) {
      map.set(item.id, item);
    }
  }
  for (const item of delta.upserted) {
    if (!deletedSet.has(item.id)) {
      map.set(item.id, item);
    }
  }
  const merged = Array.from(map.values());
  return sortFn ? merged.sort(sortFn) : merged;
}

const sortByDateDesc = <T extends { date: string; id: string }>(a: T, b: T) =>
  (b.date + b.id).localeCompare(a.date + a.id);

let activeWorkspaceUnsub: (() => void) | null = null;
const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleDebounced(key: string, fn: () => void, ms = SYNC_DEBOUNCE_MS): void {
  const prev = debounceTimers.get(key);
  if (prev !== undefined) clearTimeout(prev);
  const timer = setTimeout(() => {
    debounceTimers.delete(key);
    fn();
  }, ms);
  debounceTimers.set(key, timer);
}

function clearAllDebounces(): void {
  for (const timer of debounceTimers.values()) {
    clearTimeout(timer);
  }
  debounceTimers.clear();
}

function formatCloudError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string; operationType?: string };
    if (parsed && typeof parsed.error === 'string') {
      const shortPath = parsed.path ? parsed.path.replace(/^users\/[^/]+\//, '') : '';
      return shortPath ? `${shortPath}: ${parsed.error}` : parsed.error;
    }
  } catch {
    // not a structured JSON error
  }
  return raw;
}

function notifyCloudError(
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void,
  error: unknown,
  setCloudError?: (msg: string) => void
): void {
  const detail = formatCloudError(error);
  setCloudError?.(detail);
  if (detail.includes('Quota exceeded')) {
    showToast('Перевищено денний ліміт Firestore. Дані збережено локально.', 'error');
    return;
  }
  if (detail.includes('No document to update') || detail.includes('not-found')) {
    showToast('У хмарі бракує записів. Натисніть «Повторити перенос» у налаштуваннях.', 'error');
    return;
  }
  const compact = detail.length > 90 ? `${detail.slice(0, 87)}...` : detail;
  showToast(`Помилка синхронізації: ${compact}`, 'error');
}

export interface AppStoreState {
  data: AppData;
  activeTab: AppTab;
  theme: 'light' | 'dark';

  // Auth & Realtime Delta Cloud Sync
  user: User | null;
  authReady: boolean;
  cloudInitialized: boolean;
  cloudLoading: boolean;
  syncing: boolean;
  syncPaused: boolean;
  pendingSyncCount: number;
  cloudError: string | null;

  // Sheets & modals
  quickAddOpen: boolean;
  quickAddMode: QuickAddMode;
  editingRefuel: RefuelEntry | null;
  editingService: ServiceEntry | null;
  vehicleSheetOpen: boolean;
  stationSheetOpen: boolean;
  settingsSheetOpen: boolean;

  // Toast
  toast: ToastMessage | null;

  // Derived helpers
  getActiveVehicle: () => Vehicle;
  getActiveStation: () => StationPreset;

  // Auth / Cloud lifecycle actions
  initAuthListener: () => () => void;
  signInWithGoogle: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
  syncLocalToCloud: () => Promise<void>;
  toggleSyncPaused: () => void;
  resyncFromScratch: () => Promise<void>;

  // Navigation & Theme
  setActiveTab: (tab: AppTab) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;

  // Calculator state updates
  setCalcMode: (mode: CalcMode) => void;
  setHorizon: (horizon: HorizonKey) => void;
  setCustomKm: (km: number) => void;
  setCostBase: (base: CostBase) => void;
  setSensitivityPct: (pct: number) => void;
  toggleIncludeWarmup: () => void;
  updateFuelConfig: (fuelType: FuelType, patch: Partial<FuelConfig>) => void;
  applyPumpPrices: (prices: Partial<Record<FuelType, number>>, sourceLabel?: string) => void;

  // Vehicle management
  selectVehicle: (id: string) => void;
  addVehicle: (vehicle: Vehicle) => void;
  updateVehicle: (id: string, patch: Partial<Vehicle>) => void;
  deleteVehicle: (id: string) => void;

  // Station presets
  selectStation: (stationId: string, applyToActiveCar?: boolean) => void;
  addStation: (station: StationPreset, applyToActiveCar?: boolean) => void;
  updateStation: (stationId: string, patch: Partial<StationPreset>, applyToActiveCar?: boolean) => void;
  deleteStation: (stationId: string) => void;

  // Refuels CRUD
  addRefuel: (entry: Omit<RefuelEntry, 'id'>) => void;
  updateRefuel: (entry: RefuelEntry) => void;
  deleteRefuel: (id: string) => void;

  // Service CRUD
  addService: (entry: Omit<ServiceEntry, 'id'>) => void;
  updateService: (entry: ServiceEntry) => void;
  deleteService: (id: string) => void;

  // Data backup & reset
  exportJson: () => string;
  importJson: (raw: string) => boolean;
  resetData: () => void;

  // Sheets & modals
  openQuickAdd: (mode?: QuickAddMode) => void;
  openEditRefuel: (entry: RefuelEntry) => void;
  openEditService: (entry: ServiceEntry) => void;
  closeQuickAdd: () => void;
  setVehicleSheetOpen: (open: boolean) => void;
  setStationSheetOpen: (open: boolean) => void;
  setSettingsSheetOpen: (open: boolean) => void;

  // Toast
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

const initialData = loadInitialData();
const initialTheme = loadInitialTheme();
const initialSyncPaused = loadInitialSyncPaused();
applyThemeDom(initialTheme);
syncQueue.setPaused(initialSyncPaused);

export const useAppStore = create<AppStoreState>((set, get) => {
  syncQueue.configure({
    onLimitHit: (msg) => get().showToast(msg, 'info'),
    onQueueError: (err) =>
      notifyCloudError(get().showToast, err, (cloudError) => set({ cloudError })),
    onFlushState: (flushing, pendingCount) => set({ syncing: flushing, pendingSyncCount: pendingCount }),
  });

  const attachDeltaListeners = (
    uid: string,
    options?: {
      replaceLocalCollections?: boolean;
      clearEmptyRefuelsServices?: boolean;
      notifyOnHydrate?: boolean;
    }
  ) => {
    if (activeWorkspaceUnsub) {
      activeWorkspaceUnsub();
      activeWorkspaceUnsub = null;
    }

    const replacePending = new Set<'vehicles' | 'stations' | 'refuels' | 'services'>(
      options?.replaceLocalCollections ? ['vehicles', 'stations', 'refuels', 'services'] : []
    );
    let hydrateTimer: ReturnType<typeof setTimeout> | null = null;
    let pulledCount = 0;

    const markHydrated = (deltaCount: number) => {
      if (deltaCount <= 0) return;
      pulledCount += deltaCount;
      setLastSyncedUid(uid);
      if (!options?.notifyOnHydrate) return;
      if (hydrateTimer !== null) clearTimeout(hydrateTimer);
      hydrateTimer = setTimeout(() => {
        hydrateTimer = null;
        if (pulledCount > 0) {
          get().showToast(`Дані з хмари синхронізовано (${pulledCount} записів)`);
          pulledCount = 0;
        }
      }, 450);
    };

    const unsub = subscribeUserWorkspaceDelta(uid, {
      onSettings: (settings) => {
        if (!settings) {
          // Keep cloudInitialized true if other collections already exist in Firestore
          set({ cloudLoading: false });
          return;
        }
        const nextTheme = settings.theme === 'dark' ? 'dark' : 'light';
        applyThemeDom(nextTheme);
        setLastSyncedUid(uid);
        set((state) => {
          const nextData: AppData = {
            ...state.data,
            activeVehicleId: settings.activeVehicleId,
            activeStationId: settings.activeStationId,
            activeFuelForStationBadge: settings.activeFuelForStationBadge,
            calcMode: settings.calcMode,
            horizon: settings.horizon,
            customKm: settings.customKm,
            costBase: settings.costBase,
            sensitivityPct: settings.sensitivityPct,
            includeWarmupInLpg: settings.includeWarmupInLpg,
          };
          saveLocalData(nextData);
          return {
            data: nextData,
            theme: nextTheme,
            cloudInitialized: true,
            cloudLoading: false,
            cloudError: null,
          };
        });
      },
      onVehiclesDelta: (delta) => {
        const shouldReplace = replacePending.delete('vehicles');
        set((state) => {
          const base = shouldReplace ? [] : state.data.vehicles;
          const vehicles = mergeDelta(base, delta);
          if (vehicles.length === 0) return { cloudLoading: false };
          const hasActive = vehicles.some((v) => v.id === state.data.activeVehicleId);
          const nextData: AppData = {
            ...state.data,
            vehicles,
            activeVehicleId: hasActive ? state.data.activeVehicleId : vehicles[0].id,
          };
          saveLocalData(nextData);
          return { data: nextData, cloudInitialized: true, cloudLoading: false, cloudError: null };
        });
        markHydrated(delta.upserted.length);
      },
      onStationsDelta: (delta) => {
        const shouldReplace = replacePending.delete('stations');
        set((state) => {
          const base = shouldReplace ? [] : state.data.stations;
          const stations = mergeDelta(base, delta);
          if (stations.length === 0) return { cloudLoading: false };
          const hasActive = stations.some((s) => s.id === state.data.activeStationId);
          const nextData: AppData = {
            ...state.data,
            stations,
            activeStationId: hasActive ? state.data.activeStationId : stations[0].id,
          };
          saveLocalData(nextData);
          return { data: nextData, cloudInitialized: true, cloudLoading: false, cloudError: null };
        });
        markHydrated(delta.upserted.length);
      },
      onRefuelsDelta: (delta) => {
        const shouldReplace = replacePending.delete('refuels');
        set((state) => {
          const base = shouldReplace ? [] : state.data.refuels;
          const refuels = mergeDelta(base, delta, sortByDateDesc);
          const nextData: AppData = { ...state.data, refuels };
          saveLocalData(nextData);
          return { data: nextData, cloudInitialized: true, cloudLoading: false, cloudError: null };
        });
        markHydrated(delta.upserted.length);
      },
      onServicesDelta: (delta) => {
        const shouldReplace = replacePending.delete('services');
        set((state) => {
          const base = shouldReplace ? [] : state.data.services;
          const services = mergeDelta(base, delta, sortByDateDesc);
          const nextData: AppData = { ...state.data, services };
          saveLocalData(nextData);
          return { data: nextData, cloudInitialized: true, cloudLoading: false, cloudError: null };
        });
        markHydrated(delta.upserted.length);
      },
      onCollectionEmpty: (colName) => {
        if (!options?.clearEmptyRefuelsServices) return;
        if (colName !== 'refuels' && colName !== 'services') return;
        replacePending.delete(colName);
        set((state) => {
          const nextData: AppData = { ...state.data, [colName]: [] };
          saveLocalData(nextData);
          return { data: nextData, cloudLoading: false };
        });
      },
      onError: (err) => {
        notifyCloudError(get().showToast, err, (cloudError) =>
          set({ cloudError, cloudLoading: false })
        );
      },
    });

    activeWorkspaceUnsub = () => {
      if (hydrateTimer !== null) {
        clearTimeout(hydrateTimer);
        hydrateTimer = null;
      }
      unsub();
    };
  };

  const ensureCloudWorkspace = async (uid: string): Promise<boolean> => {
    const state = get();
    if (state.cloudInitialized) return true;
    if (state.syncPaused) return false;
    try {
      set({ syncing: true });
      const res = await uploadFullWorkspace(uid, state.data, state.theme);
      setLastSyncedUid(uid);
      set({ cloudInitialized: true, cloudError: null });
      if (res.truncated) {
        state.showToast(`Перенесено перші ${res.committed} записів (ліміт батчів).`, 'info');
      }
      return true;
    } catch (err) {
      notifyCloudError(state.showToast, err, (cloudError) => set({ cloudError }));
      return false;
    } finally {
      set({ syncing: false });
    }
  };

  const persistSettings = (debounced = false) => {
    const { user, cloudInitialized, data, theme } = get();
    saveLocalData(data);
    if (!user || !cloudInitialized) return;
    const run = () => queueSaveSettings(user.uid, extractSettings(get().data, get().theme), false);
    if (debounced) {
      scheduleDebounced('settings', run, SYNC_DEBOUNCE_MS);
    } else {
      run();
    }
  };

  const persistVehicle = (vehicle: Vehicle, isCreate: boolean, debounced = false) => {
    const { user, cloudInitialized } = get();
    if (!user) return;
    const run = () => {
      if (!cloudInitialized) {
        void ensureCloudWorkspace(user.uid);
        return;
      }
      queueUpsertVehicle(user.uid, vehicle, isCreate);
    };
    if (debounced) {
      scheduleDebounced(`vehicle:${vehicle.id}`, run, SYNC_DEBOUNCE_MS);
    } else {
      run();
    }
  };

  const persistStation = (station: StationPreset, isCreate: boolean, debounced = false) => {
    const { user, cloudInitialized } = get();
    if (!user) return;
    const run = () => {
      if (!cloudInitialized) {
        void ensureCloudWorkspace(user.uid);
        return;
      }
      queueUpsertStation(user.uid, station, isCreate);
    };
    if (debounced) {
      scheduleDebounced(`station:${station.id}`, run, SYNC_DEBOUNCE_MS);
    } else {
      run();
    }
  };

  return {
    data: initialData,
    activeTab: 'calculator',
    theme: initialTheme,

    user: null,
    authReady: false,
    cloudInitialized: false,
    cloudLoading: false,
    syncing: false,
    syncPaused: initialSyncPaused,
    pendingSyncCount: 0,
    cloudError: null,

    quickAddOpen: false,
    quickAddMode: 'refuel',
    editingRefuel: null,
    editingService: null,
    vehicleSheetOpen: false,
    stationSheetOpen: false,
    settingsSheetOpen: false,

    toast: null,

    getActiveVehicle: () => {
      const { vehicles, activeVehicleId } = get().data;
      return vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0];
    },

    getActiveStation: () => {
      const { stations, activeStationId } = get().data;
      return stations.find((s) => s.id === activeStationId) ?? stations[0];
    },

    initAuthListener: () => {
      const unsubAuth = onAuthStateChanged(auth, async (user) => {
        if (activeWorkspaceUnsub) {
          activeWorkspaceUnsub();
          activeWorkspaceUnsub = null;
        }
        clearAllDebounces();
        syncQueue.clear();

        if (!user) {
          set({
            user: null,
            authReady: true,
            cloudInitialized: false,
            cloudLoading: false,
            syncing: false,
            pendingSyncCount: 0,
            cloudError: null,
          });
          return;
        }

        set({
          user,
          authReady: true,
          cloudLoading: true,
          cloudError: null,
        });

        try {
          const hasLocal = hasSavedLocalData();
          const lastUid = getLastSyncedUid();
          const switchedAccount = Boolean(lastUid && lastUid !== user.uid);
          const needsFullPull = !hasLocal || lastUid !== user.uid;

          if (needsFullPull) {
            resetSyncCursors(user.uid);
          }

          const exists = await checkUserCloudInitialized(user.uid);
          set({ cloudInitialized: exists });
          if (exists && !get().syncPaused) {
            setLastSyncedUid(user.uid);
            attachDeltaListeners(user.uid, {
              replaceLocalCollections: !hasLocal || switchedAccount,
              clearEmptyRefuelsServices: !hasLocal || switchedAccount,
              notifyOnHydrate: needsFullPull,
            });
          }
          set({ cloudLoading: false });
        } catch (err) {
          notifyCloudError(get().showToast, err, (cloudError) =>
            set({ cloudLoading: false, cloudError })
          );
        }
      });

      return () => {
        unsubAuth();
        if (activeWorkspaceUnsub) {
          activeWorkspaceUnsub();
          activeWorkspaceUnsub = null;
        }
        clearAllDebounces();
      };
    },

    signInWithGoogle: async () => {
      try {
        await getPlatform().signInWithGoogle();
        get().showToast('Вхід виконано успішно');
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          return;
        }
        console.error('Google Sign-In failed:', code, err);
        if (code === 'auth/unauthorized-domain') {
          get().showToast(
            `Домен «${getPlatform().getHostLabel()}» не дозволено в Firebase Auth → Authorized domains`,
            'error'
          );
          return;
        }
        if (code === 'auth/popup-blocked') {
          get().showToast('Браузер заблокував вікно входу Google. Дозвольте спливаючі вікна.', 'error');
          return;
        }
        if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
          get().showToast('Перевірте змінні VITE_FIREBASE_* у налаштуваннях Netlify.', 'error');
          return;
        }
        if (code === 'auth/network-request-failed') {
          get().showToast('Помилка мережі під час входу через Google.', 'error');
          return;
        }
        const message = err instanceof Error ? err.message : '';
        if (code === 'auth/internal-error' && message.includes('DB_TIMEOUT')) {
          get().showToast('Сховище браузера тимчасово зайняте (DB_TIMEOUT). Оновіть сторінку та спробуйте ще раз.', 'error');
          return;
        }
        get().showToast(
          code ? `Не вдалося увійти через Google (${code})` : 'Не вдалося увійти через Google',
          'error'
        );
      }
    },

    signOutGoogle: async () => {
      try {
        clearAllDebounces();
        syncQueue.clear();
        if (activeWorkspaceUnsub) {
          activeWorkspaceUnsub();
          activeWorkspaceUnsub = null;
        }
        await signOut(auth);
        get().showToast('Ви вийшли з акаунту', 'info');
      } catch {
        get().showToast('Помилка під час виходу', 'error');
      }
    },

    syncLocalToCloud: async () => {
      const { user, data, theme, showToast, syncPaused } = get();
      if (!user) {
        showToast('Спочатку увійдіть через Google', 'info');
        return;
      }
      if (syncPaused) {
        showToast('Синхронізація на паузі. Увімкніть її перед переносом.', 'info');
        return;
      }
      set({ syncing: true });
      try {
        const res = await uploadFullWorkspace(user.uid, data, theme);
        setLastSyncedUid(user.uid);
        set({ cloudInitialized: true, cloudError: null });
        attachDeltaListeners(user.uid);
        if (res.truncated) {
          showToast(`Перенесено перші ${res.committed} документів (ліміт батчів).`, 'info');
        } else {
          showToast(`Синхронізовано (${res.committed} док.)`);
        }
      } catch (err) {
        notifyCloudError(showToast, err, (cloudError) => set({ cloudError }));
      } finally {
        set({ syncing: false });
      }
    },

    toggleSyncPaused: () => {
      const next = !get().syncPaused;
      try {
        getStorage().setItem(SYNC_PAUSED_KEY, String(next));
      } catch {
        // ignore
      }
      syncQueue.setPaused(next);
      set({ syncPaused: next });

      const { user, cloudInitialized, showToast } = get();
      if (next) {
        if (activeWorkspaceUnsub) {
          activeWorkspaceUnsub();
          activeWorkspaceUnsub = null;
        }
        showToast('Хмарну синхронізацію призупинено (економія запитів)', 'info');
      } else {
        if (user && cloudInitialized) {
          attachDeltaListeners(user.uid);
        }
        showToast('Дельта-синхронізацію відновлено');
      }
    },

    resyncFromScratch: async () => {
      const { user, syncPaused, showToast } = get();
      if (!user) return;
      if (syncPaused) {
        showToast('Спершу увімкніть синхронізацію', 'info');
        return;
      }
      resetSyncCursors(user.uid);
      set({ cloudLoading: true, cloudError: null });
      try {
        const exists = await checkUserCloudInitialized(user.uid);
        set({ cloudInitialized: exists });
        if (!exists) {
          set({ cloudLoading: false });
          showToast('У хмарі ще немає збережених даних для цього акаунту', 'info');
          return;
        }
        setLastSyncedUid(user.uid);
        attachDeltaListeners(user.uid, {
          replaceLocalCollections: false,
          clearEmptyRefuelsServices: false,
          notifyOnHydrate: true,
        });
        set({ cloudLoading: false });
        showToast('Підтягуємо дані з хмари...', 'info');
      } catch (err) {
        notifyCloudError(showToast, err, (cloudError) =>
          set({ cloudLoading: false, cloudError })
        );
      }
    },

    setActiveTab: (activeTab) => set({ activeTab }),

    setTheme: (theme) => {
      applyThemeDom(theme);
      set({ theme });
      persistSettings(false);
    },

    toggleTheme: () => {
      const next = get().theme === 'dark' ? 'light' : 'dark';
      applyThemeDom(next);
      set({ theme: next });
      persistSettings(false);
    },

    setCalcMode: (calcMode) => {
      set((state) => ({ data: { ...state.data, calcMode } }));
      persistSettings(false);
    },

    setHorizon: (horizon) => {
      set((state) => ({ data: { ...state.data, horizon } }));
      persistSettings(false);
    },

    setCustomKm: (customKm) => {
      const clamped = Math.max(1, Math.min(500000, customKm));
      set((state) => ({ data: { ...state.data, customKm: clamped } }));
      persistSettings(true);
    },

    setCostBase: (costBase) => {
      set((state) => ({ data: { ...state.data, costBase } }));
      persistSettings(false);
    },

    setSensitivityPct: (sensitivityPct) => {
      const clamped = Math.max(-60, Math.min(60, sensitivityPct));
      set((state) => ({ data: { ...state.data, sensitivityPct: clamped } }));
      persistSettings(true);
    },

    toggleIncludeWarmup: () => {
      set((state) => ({
        data: { ...state.data, includeWarmupInLpg: !state.data.includeWarmupInLpg },
      }));
      persistSettings(false);
    },

    updateFuelConfig: (fuelType, patch) => {
      let updatedVehicle: Vehicle | null = null;
      set((state) => {
        const nextVehicles = state.data.vehicles.map((v) => {
          if (v.id !== state.data.activeVehicleId) return v;
          const next: Vehicle = {
            ...v,
            fuels: {
              ...v.fuels,
              [fuelType]: {
                ...v.fuels[fuelType],
                ...patch,
              },
            },
          };
          updatedVehicle = next;
          return next;
        });
        const nextData = { ...state.data, vehicles: nextVehicles };
        saveLocalData(nextData);
        return { data: nextData };
      });
      if (updatedVehicle) persistVehicle(updatedVehicle, false, true);
    },

    applyPumpPrices: (prices, sourceLabel) => {
      let updatedVehicle: Vehicle | null = null;
      let changedCount = 0;

      set((state) => {
        const nextVehicles = state.data.vehicles.map((v) => {
          if (v.id !== state.data.activeVehicleId) return v;
          const nextFuels = { ...v.fuels };
          for (const ft of ['lpg', 'petrol', 'diesel'] as FuelType[]) {
            const p = prices[ft];
            if (typeof p === 'number' && Number.isFinite(p) && p > 0) {
              const rounded = Math.round(p * 100) / 100;
              nextFuels[ft] = { ...nextFuels[ft], pumpPrice: rounded };
              changedCount += 1;
            }
          }
          if (changedCount === 0) return v;
          const next: Vehicle = { ...v, fuels: nextFuels };
          updatedVehicle = next;
          return next;
        });
        if (!updatedVehicle) return state;
        const nextData = { ...state.data, vehicles: nextVehicles };
        saveLocalData(nextData);
        return { data: nextData };
      });

      if (updatedVehicle) {
        persistVehicle(updatedVehicle, false, false);
        get().showToast(
          sourceLabel
            ? `Ціни стели оновлено: ${sourceLabel}`
            : 'Ціни стели оновлено'
        );
      }
    },

    selectVehicle: (id) => {
      const found = get().data.vehicles.find((v) => v.id === id);
      set((state) => ({ data: { ...state.data, activeVehicleId: id } }));
      persistSettings(false);
      if (found) get().showToast(`Обрано: ${found.name}`, 'info');
    },

    addVehicle: (vehicle) => {
      set((state) => {
        const nextData: AppData = {
          ...state.data,
          vehicles: [...state.data.vehicles, vehicle],
          activeVehicleId: vehicle.id,
        };
        saveLocalData(nextData);
        return { data: nextData };
      });
      const { user, cloudInitialized, showToast } = get();
      if (user) {
        if (!cloudInitialized) {
          void ensureCloudWorkspace(user.uid);
        } else {
          queueUpsertVehicle(user.uid, vehicle, true);
          queueSaveSettings(user.uid, extractSettings(get().data, get().theme), false);
        }
      }
      showToast(`Додано авто: ${vehicle.name}`);
    },

    updateVehicle: (id, patch) => {
      let updatedVehicle: Vehicle | null = null;
      set((state) => {
        const nextVehicles = state.data.vehicles.map((v) => {
          if (v.id !== id) return v;
          const next = { ...v, ...patch };
          updatedVehicle = next;
          return next;
        });
        const nextData = { ...state.data, vehicles: nextVehicles };
        saveLocalData(nextData);
        return { data: nextData };
      });
      if (updatedVehicle) persistVehicle(updatedVehicle, false, true);
    },

    deleteVehicle: (id) => {
      const prev = get().data;
      if (prev.vehicles.length <= 1) return;
      const targetVehicle = prev.vehicles.find((v) => v.id === id);
      const relatedRefuels = prev.refuels.filter((r) => r.vehicleId === id);
      const relatedServices = prev.services.filter((s) => s.vehicleId === id);
      const nextVehicles = prev.vehicles.filter((v) => v.id !== id);
      const nextActiveId = prev.activeVehicleId === id ? nextVehicles[0].id : prev.activeVehicleId;

      set((state) => {
        const nextData: AppData = {
          ...state.data,
          vehicles: nextVehicles,
          activeVehicleId: nextActiveId,
          refuels: state.data.refuels.filter((r) => r.vehicleId !== id),
          services: state.data.services.filter((s) => s.vehicleId !== id),
        };
        saveLocalData(nextData);
        return { data: nextData };
      });

      const { user, cloudInitialized, showToast } = get();
      if (user && cloudInitialized && targetVehicle) {
        queueDeleteVehicle(user.uid, targetVehicle, relatedRefuels, relatedServices);
        queueSaveSettings(user.uid, extractSettings(get().data, get().theme), false);
      }
      showToast('Автомобіль видалено', 'info');
    },

    selectStation: (stationId, applyToActiveCar = true) => {
      const station = get().data.stations.find((s) => s.id === stationId);
      if (!station) return;
      let updatedVehicle: Vehicle | null = null;

      set((state) => {
        const nextVehicles = applyToActiveCar
          ? state.data.vehicles.map((v) => {
              if (v.id !== state.data.activeVehicleId) return v;
              const next = applyStationToVehicle(v, station);
              updatedVehicle = next;
              return next;
            })
          : state.data.vehicles;
        const nextData: AppData = {
          ...state.data,
          activeStationId: stationId,
          vehicles: nextVehicles,
        };
        saveLocalData(nextData);
        return { data: nextData };
      });

      persistSettings(false);
      if (updatedVehicle) persistVehicle(updatedVehicle, false, false);
      get().showToast(`АЗС оновлено: ${station.name}`);
    },

    addStation: (station, applyToActiveCar = true) => {
      let updatedVehicle: Vehicle | null = null;
      set((state) => {
        const nextVehicles = applyToActiveCar
          ? state.data.vehicles.map((v) => {
              if (v.id !== state.data.activeVehicleId) return v;
              const next = applyStationToVehicle(v, station);
              updatedVehicle = next;
              return next;
            })
          : state.data.vehicles;
        const nextData: AppData = {
          ...state.data,
          stations: [...state.data.stations, station],
          activeStationId: station.id,
          vehicles: nextVehicles,
        };
        saveLocalData(nextData);
        return { data: nextData };
      });
      const { user, cloudInitialized, showToast } = get();
      if (user) {
        if (!cloudInitialized) {
          void ensureCloudWorkspace(user.uid);
        } else {
          queueUpsertStation(user.uid, station, true);
          if (updatedVehicle) queueUpsertVehicle(user.uid, updatedVehicle, false);
          queueSaveSettings(user.uid, extractSettings(get().data, get().theme), false);
        }
      }
      showToast(`Додано АЗС: ${station.name}`);
    },

    updateStation: (stationId, patch, applyToActiveCar = true) => {
      let updatedStation: StationPreset | null = null;
      let updatedVehicle: Vehicle | null = null;

      set((state) => {
        const nextStations = state.data.stations.map((s) => {
          if (s.id !== stationId) return s;
          const next = { ...s, ...patch };
          updatedStation = next;
          return next;
        });
        const nextVehicles =
          applyToActiveCar && updatedStation && state.data.activeStationId === stationId
            ? state.data.vehicles.map((v) => {
                if (v.id !== state.data.activeVehicleId) return v;
                const next = applyStationToVehicle(v, updatedStation!);
                updatedVehicle = next;
                return next;
              })
            : state.data.vehicles;
        const nextData: AppData = {
          ...state.data,
          stations: nextStations,
          vehicles: nextVehicles,
        };
        saveLocalData(nextData);
        return { data: nextData };
      });

      if (updatedStation) {
        persistStation(updatedStation, false, false);
        get().showToast(`АЗС оновлено: ${(updatedStation as StationPreset).name}`);
      }
      if (updatedVehicle) persistVehicle(updatedVehicle, false, false);
    },

    deleteStation: (stationId) => {
      const prev = get().data;
      if (prev.stations.length <= 1) return;
      const target = prev.stations.find((s) => s.id === stationId);
      if (!target) return;
      const nextStations = prev.stations.filter((s) => s.id !== stationId);
      const nextActiveId = prev.activeStationId === stationId ? nextStations[0].id : prev.activeStationId;

      set((state) => {
        const nextData: AppData = {
          ...state.data,
          stations: nextStations,
          activeStationId: nextActiveId,
        };
        saveLocalData(nextData);
        return { data: nextData };
      });

      const { user, cloudInitialized, showToast } = get();
      if (user && cloudInitialized) {
        queueDeleteStation(user.uid, target);
        queueSaveSettings(user.uid, extractSettings(get().data, get().theme), false);
      }
      showToast(`АЗС видалено: ${target.name}`, 'info');
    },

    addRefuel: (entry) => {
      const id = `ref-${Date.now()}`;
      const newEntry: RefuelEntry = { ...entry, id };
      let updatedVehicle: Vehicle | null = null;

      set((state) => {
        const nextVehicles = state.data.vehicles.map((v) => {
          if (v.id !== entry.vehicleId) return v;
          const next: Vehicle = {
            ...v,
            odometer: Math.max(v.odometer, entry.odometer),
            fuels: {
              ...v.fuels,
              [entry.fuelType]: {
                ...v.fuels[entry.fuelType],
                pumpPrice: entry.pumpPrice,
              },
            },
          };
          updatedVehicle = next;
          return next;
        });
        const nextData: AppData = {
          ...state.data,
          refuels: [newEntry, ...state.data.refuels],
          vehicles: nextVehicles,
        };
        saveLocalData(nextData);
        return { data: nextData };
      });

      const { user, cloudInitialized, showToast } = get();
      if (user) {
        if (!cloudInitialized) {
          void ensureCloudWorkspace(user.uid);
        } else {
          queueUpsertRefuel(user.uid, newEntry, true);
          if (updatedVehicle) queueUpsertVehicle(user.uid, updatedVehicle, false);
        }
      }
      showToast('Заправку збережено');
    },

    updateRefuel: (entry) => {
      let updatedVehicle: Vehicle | null = null;
      set((state) => {
        const nextVehicles = state.data.vehicles.map((v) => {
          if (v.id !== entry.vehicleId) return v;
          const next = { ...v, odometer: Math.max(v.odometer, entry.odometer) };
          updatedVehicle = next;
          return next;
        });
        const nextData: AppData = {
          ...state.data,
          refuels: state.data.refuels.map((r) => (r.id === entry.id ? entry : r)),
          vehicles: nextVehicles,
        };
        saveLocalData(nextData);
        return { data: nextData };
      });

      const { user, cloudInitialized, showToast } = get();
      if (user && cloudInitialized) {
        queueUpsertRefuel(user.uid, entry, false);
        if (updatedVehicle) queueUpsertVehicle(user.uid, updatedVehicle, false);
      }
      showToast('Запис заправки оновлено');
    },

    deleteRefuel: (id) => {
      const target = get().data.refuels.find((r) => r.id === id);
      set((state) => {
        const nextData: AppData = {
          ...state.data,
          refuels: state.data.refuels.filter((r) => r.id !== id),
        };
        saveLocalData(nextData);
        return { data: nextData };
      });
      const { user, cloudInitialized, showToast } = get();
      if (user && cloudInitialized && target) {
        queueDeleteRefuel(user.uid, target);
      }
      showToast('Заправку видалено', 'info');
    },

    addService: (entry) => {
      const id = `srv-${Date.now()}`;
      const newEntry: ServiceEntry = { ...entry, id };
      let updatedVehicle: Vehicle | null = null;

      set((state) => {
        const nextVehicles = state.data.vehicles.map((v) => {
          if (v.id !== entry.vehicleId) return v;
          const next = { ...v, odometer: Math.max(v.odometer, entry.odometer) };
          updatedVehicle = next;
          return next;
        });
        const nextData: AppData = {
          ...state.data,
          services: [newEntry, ...state.data.services],
          vehicles: nextVehicles,
        };
        saveLocalData(nextData);
        return { data: nextData };
      });

      const { user, cloudInitialized, showToast } = get();
      if (user) {
        if (!cloudInitialized) {
          void ensureCloudWorkspace(user.uid);
        } else {
          queueUpsertService(user.uid, newEntry, true);
          if (updatedVehicle) queueUpsertVehicle(user.uid, updatedVehicle, false);
        }
      }
      showToast('Запис сервісу додано');
    },

    updateService: (entry) => {
      let updatedVehicle: Vehicle | null = null;
      set((state) => {
        const nextVehicles = state.data.vehicles.map((v) => {
          if (v.id !== entry.vehicleId) return v;
          const next = { ...v, odometer: Math.max(v.odometer, entry.odometer) };
          updatedVehicle = next;
          return next;
        });
        const nextData: AppData = {
          ...state.data,
          services: state.data.services.map((s) => (s.id === entry.id ? entry : s)),
          vehicles: nextVehicles,
        };
        saveLocalData(nextData);
        return { data: nextData };
      });

      const { user, cloudInitialized, showToast } = get();
      if (user && cloudInitialized) {
        queueUpsertService(user.uid, entry, false);
        if (updatedVehicle) queueUpsertVehicle(user.uid, updatedVehicle, false);
      }
      showToast('Запис сервісу оновлено');
    },

    deleteService: (id) => {
      const target = get().data.services.find((s) => s.id === id);
      set((state) => {
        const nextData: AppData = {
          ...state.data,
          services: state.data.services.filter((s) => s.id !== id),
        };
        saveLocalData(nextData);
        return { data: nextData };
      });
      const { user, cloudInitialized, showToast } = get();
      if (user && cloudInitialized && target) {
        queueDeleteService(user.uid, target);
      }
      showToast('Запис сервісу видалено', 'info');
    },

    exportJson: () => JSON.stringify(get().data, null, 2),

    importJson: (raw) => {
      const { showToast, user, theme, syncPaused } = get();
      try {
        const parsed = JSON.parse(raw) as AppData;
        if (!parsed || !Array.isArray(parsed.vehicles) || parsed.vehicles.length === 0) {
          showToast('Невірний формат файлу резервної копії', 'error');
          return false;
        }
        saveLocalData(parsed);
        set({ data: parsed });
        if (user && !syncPaused) {
          set({ syncing: true });
          uploadFullWorkspace(user.uid, parsed, theme)
            .then((res) => {
              setLastSyncedUid(user.uid);
              set({ cloudInitialized: true });
              if (res.truncated) {
                showToast(`Імпортовано у хмару перші ${res.committed} док. (ліміт батчів).`, 'info');
              }
            })
            .catch((err) => notifyCloudError(showToast, err, (cloudError) => set({ cloudError })))
            .finally(() => set({ syncing: false }));
        }
        showToast('Дані успішно відновлено');
        return true;
      } catch {
        showToast('Помилка читання JSON файлу', 'error');
        return false;
      }
    },

    resetData: () => {
      const fresh = createSeedData();
      saveLocalData(fresh);
      set({ data: fresh });
      const { user, theme, showToast, syncPaused } = get();
      if (user && !syncPaused) {
        set({ syncing: true });
        resetSyncCursors(user.uid);
        uploadFullWorkspace(user.uid, fresh, theme)
          .then(() => {
            setLastSyncedUid(user.uid);
            set({ cloudInitialized: true, cloudError: null });
            attachDeltaListeners(user.uid);
          })
          .catch((err) => notifyCloudError(showToast, err, (cloudError) => set({ cloudError })))
          .finally(() => set({ syncing: false }));
      }
      showToast('Скинуто до стартових даних', 'info');
    },

    openQuickAdd: (mode = 'refuel') =>
      set({
        editingRefuel: null,
        editingService: null,
        quickAddMode: mode,
        quickAddOpen: true,
      }),

    openEditRefuel: (entry) =>
      set({
        editingService: null,
        editingRefuel: entry,
        quickAddMode: 'refuel',
        quickAddOpen: true,
      }),

    openEditService: (entry) =>
      set({
        editingRefuel: null,
        editingService: entry,
        quickAddMode: 'service',
        quickAddOpen: true,
      }),

    closeQuickAdd: () =>
      set({
        quickAddOpen: false,
        editingRefuel: null,
        editingService: null,
      }),

    setVehicleSheetOpen: (vehicleSheetOpen) => set({ vehicleSheetOpen }),
    setStationSheetOpen: (stationSheetOpen) => set({ stationSheetOpen }),
    setSettingsSheetOpen: (settingsSheetOpen) => set({ settingsSheetOpen }),

    showToast: (text, tone = 'success') => {
      const id = Date.now();
      set({ toast: { id, text, tone } });
      setTimeout(() => {
        set((state) => (state.toast && state.toast.id === id ? { toast: null } : state));
      }, 2800);
    },
  };
});

export function useActiveVehicle(): Vehicle {
  return useAppStore(
    (s) => s.data.vehicles.find((v) => v.id === s.data.activeVehicleId) ?? s.data.vehicles[0]
  );
}

export function useActiveStation(): StationPreset {
  return useAppStore(
    (s) => s.data.stations.find((st) => st.id === s.data.activeStationId) ?? s.data.stations[0]
  );
}
