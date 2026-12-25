import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  LogIn,
  LogOut,
  Moon,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import {
  SYNC_MAX_BATCH_SIZE,
  SYNC_MAX_WRITES_PER_MINUTE,
  SYNC_QUERY_LIMIT,
} from "@autovikua/core";
import { useAppStore } from "@autovikua/core";
import { SheetModal } from './SheetModal';

export function SettingsSheet() {
  const data = useAppStore((s) => s.data);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const settingsSheetOpen = useAppStore((s) => s.settingsSheetOpen);
  const setSettingsSheetOpen = useAppStore((s) => s.setSettingsSheetOpen);
  const exportJson = useAppStore((s) => s.exportJson);
  const importJson = useAppStore((s) => s.importJson);
  const resetData = useAppStore((s) => s.resetData);
  const showToast = useAppStore((s) => s.showToast);

  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const cloudInitialized = useAppStore((s) => s.cloudInitialized);
  const syncing = useAppStore((s) => s.syncing);
  const syncPaused = useAppStore((s) => s.syncPaused);
  const pendingSyncCount = useAppStore((s) => s.pendingSyncCount);
  const cloudLoading = useAppStore((s) => s.cloudLoading);
  const cloudError = useAppStore((s) => s.cloudError);
  const signInWithGoogle = useAppStore((s) => s.signInWithGoogle);
  const signOutGoogle = useAppStore((s) => s.signOutGoogle);
  const syncLocalToCloud = useAppStore((s) => s.syncLocalToCloud);
  const toggleSyncPaused = useAppStore((s) => s.toggleSyncPaused);
  const resyncFromScratch = useAppStore((s) => s.resyncFromScratch);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleExport = () => {
    const content = exportJson();
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autovikua-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Резервну копію завантажено');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <SheetModal
      open={settingsSheetOpen}
      onClose={() => {
        setConfirmReset(false);
        setSettingsSheetOpen(false);
      }}
      title="Профіль та налаштування"
      subtitle="Дельта-синхронізація через Firebase (курсор serverUpdatedAt)"
    >
      <div className="flex flex-col gap-5">
        {/* Google Account & Cost-Safe Cloud Sync */}
        <section className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3">
          {!user ? (
            <>
              <div className="flex items-start gap-3">
                <CloudOff className="w-5 h-5 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <div className="font-semibold text-sm text-light-on-surface dark:text-dark-on-surface">
                    Локальний режим
                  </div>
                  <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Увійдіть через Google, щоб синхронізувати лише змінені записи через курсор.
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={!authReady}
                onClick={() => void signInWithGoogle()}
                className="min-h-[44px] w-full rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                <LogIn className="w-4 h-4" />
                <span>Увійти через Google</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Акаунт'}
                      className="w-10 h-10 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container flex items-center justify-center shrink-0">
                      <Cloud className="w-5 h-5 text-light-primary dark:text-dark-primary" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-light-on-surface dark:text-dark-on-surface truncate">
                      {user.displayName || 'Користувач Google'}
                    </div>
                    <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {user.email}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutGoogle()}
                  aria-label="Вийти з акаунту"
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:opacity-90 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Вийти</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant">
                <div className="flex items-center gap-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {syncing || cloudLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-light-primary dark:text-dark-primary shrink-0" />
                  ) : syncPaused ? (
                    <Pause className="w-3.5 h-3.5 text-amber-fuel shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary shrink-0" />
                  )}
                  <span>
                    {syncPaused
                      ? pendingSyncCount > 0
                        ? `На паузі · у черзі: ${pendingSyncCount}`
                        : 'Синхронізація на паузі'
                      : syncing || cloudLoading
                        ? 'Синхронізація...'
                        : cloudInitialized
                          ? pendingSyncCount > 0
                            ? `У черзі запису: ${pendingSyncCount}`
                            : 'Дельта-синхронізація активна'
                          : 'Потрібен перший перенос даних у хмару'}
                  </span>
                </div>
              </div>

              {cloudError && (
                <div className="rounded-xl bg-light-error-container/70 dark:bg-dark-error-container/50 border border-light-error/30 p-3 flex flex-col gap-2">
                  <div className="text-[11px] leading-relaxed text-light-on-error-container dark:text-dark-on-error-container break-words">
                    {cloudError}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={syncing || cloudLoading || syncPaused}
                      onClick={() => void resyncFromScratch()}
                      className="min-h-[36px] w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-60 transition-opacity"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Підтягнути з хмари</span>
                    </button>
                    <button
                      type="button"
                      disabled={syncing || syncPaused}
                      onClick={() => void syncLocalToCloud()}
                      className="min-h-[36px] w-full rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-60 transition-opacity"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Перенести у хмару</span>
                    </button>
                  </div>
                </div>
              )}

              {!cloudInitialized && !cloudLoading && !cloudError && (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={syncing || cloudLoading || syncPaused}
                    onClick={() => void resyncFromScratch()}
                    className="min-h-[42px] w-full rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 transition-opacity"
                  >
                    <Download className="w-4 h-4" />
                    <span>Підтягнути дані з хмари</span>
                  </button>
                  <button
                    type="button"
                    disabled={syncing || syncPaused}
                    onClick={() => void syncLocalToCloud()}
                    className="min-h-[38px] w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
                  >
                    <Cloud className="w-4 h-4" />
                    <span>Перенести локальні дані у хмару</span>
                  </button>
                </div>
              )}

              {cloudInitialized && (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={toggleSyncPaused}
                      className="min-h-[38px] rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-xs font-semibold text-light-on-surface dark:text-dark-on-surface flex items-center justify-center gap-1.5 hover:opacity-90"
                    >
                      {syncPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>{syncPaused ? 'Відновити' : 'Пауза'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={syncPaused || cloudLoading}
                      onClick={() => void resyncFromScratch()}
                      title="Обнуляє локальний курсор serverUpdatedAt, щоб повторно підтягнути останні зміни з хмари"
                      className="min-h-[38px] rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-xs font-semibold text-light-on-surface dark:text-dark-on-surface flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Скинути курсор</span>
                    </button>
                  </div>
                  {!cloudError && (
                    <button
                      type="button"
                      disabled={syncing || syncPaused}
                      onClick={() => void syncLocalToCloud()}
                      className="min-h-[38px] w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-xs font-semibold text-light-on-surface dark:text-dark-on-surface flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Повторити повний перенос у хмару</span>
                    </button>
                  )}
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
                «Скинути курсор» обнуляє мітку часу останньої синхронізації, щоб повторно підтягнути зміни з хмари.
                Ліміти черги: до {SYNC_MAX_BATCH_SIZE} оп./батч, {SYNC_QUERY_LIMIT} док./запит,{' '}
                {SYNC_MAX_WRITES_PER_MINUTE} записів/хв. Для жорсткого контролю бюджету налаштуйте{' '}
                <span className="font-semibold">Budget Alerts</span> у Google Cloud Billing.
              </p>
            </>
          )}
        </section>

        {/* Theme selector */}
        <section className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Оформлення інтерфейсу
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-[44px] rounded-xl border flex items-center justify-center gap-2 text-sm font-semibold transition-colors ${
                theme === 'light'
                  ? 'border-2 border-emerald-brand bg-light-primary-container/40 text-light-on-primary-container'
                  : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>Світла</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-[44px] rounded-xl border flex items-center justify-center gap-2 text-sm font-semibold transition-colors ${
                theme === 'dark'
                  ? 'border-2 border-dark-primary bg-dark-primary-container/60 text-dark-on-primary-container'
                  : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              <Moon className="w-4 h-4" />
              <span>Темна</span>
            </button>
          </div>
        </section>

        {/* Workspace summary */}
        <section className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-light-primary dark:text-dark-primary shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <div className="font-semibold text-sm text-light-on-surface dark:text-dark-on-surface">
              {user && cloudInitialized
                ? 'Локальний кеш + дельта-синк'
                : 'Збережено локально на пристрої'}
            </div>
            <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
              Авто: {data.vehicles.length} · Заправок: {data.refuels.length} · Записів ТО: {data.services.length}
            </div>
          </div>
        </section>

        {/* Backup / Restore */}
        <section className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Резервна копія даних
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[44px] rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-sm font-semibold text-light-on-surface dark:text-dark-on-surface flex items-center justify-center gap-2 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Експорт JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-sm font-semibold text-light-on-surface dark:text-dark-on-surface flex items-center justify-center gap-2 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>Імпорт JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </section>

        {/* Reset */}
        <section className="pt-3 border-t border-light-outline-variant/70 dark:border-dark-outline-variant">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full min-h-[42px] rounded-xl text-sm font-semibold text-coral-warn dark:text-dark-error flex items-center justify-center gap-2 hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Скинути до стартових даних</span>
            </button>
          ) : (
            <div className="rounded-xl bg-light-error-container/60 dark:bg-dark-error-container/40 p-3 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-light-on-error-container dark:text-dark-on-error-container">
                Замінити поточні записи демо-даними?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 min-h-[34px] rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  Ні
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetData();
                    setConfirmReset(false);
                    setSettingsSheetOpen(false);
                  }}
                  className="px-3 min-h-[34px] rounded-lg bg-coral-warn text-white text-xs font-semibold"
                >
                  Скинути
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </SheetModal>
  );
}
