import { useMemo, useState } from 'react';
import { Flame, Plus, Settings, Trash2, Wrench } from 'lucide-react';
import { useActiveVehicle, useAppStore } from '../store/useAppStore';
import { ServiceCategory } from '../types';
import {
  computeServiceStats,
  formatKm,
  formatNum,
  formatUAH,
} from '../utils/calculations';
import { ContextToolbar } from './ContextToolbar';

type ServiceFilter = 'all' | ServiceCategory;

const CATEGORY_LABELS: Record<ServiceCategory, string> = {
  lpg: 'ГБО',
  engine: 'Двигун',
  chassis: 'Ходова',
  other: 'Інше',
};

const FILTER_TABS: Array<{ key: ServiceFilter; label: string }> = [
  { key: 'all', label: 'Всі' },
  { key: 'lpg', label: 'ГБО' },
  { key: 'engine', label: 'Двигун' },
  { key: 'chassis', label: 'Ходова' },
  { key: 'other', label: 'Інше' },
];

export function ServiceView() {
  const data = useAppStore((s) => s.data);
  const activeVehicle = useActiveVehicle();
  const openQuickAdd = useAppStore((s) => s.openQuickAdd);
  const openEditService = useAppStore((s) => s.openEditService);
  const deleteService = useAppStore((s) => s.deleteService);
  const [filter, setFilter] = useState<ServiceFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stats = useMemo(
    () => computeServiceStats(data.services, activeVehicle),
    [data.services, activeVehicle]
  );

  const allVehicleServices = useMemo(
    () =>
      data.services
        .filter((s) => s.vehicleId === activeVehicle.id)
        .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer),
    [data.services, activeVehicle.id]
  );

  const filteredServices = useMemo(
    () => allVehicleServices.filter((s) => (filter === 'all' ? true : s.category === filter)),
    [allVehicleServices, filter]
  );

  // Build upcoming maintenance trackers from records that specify intervalKm
  const trackers = useMemo(() => {
    const items = allVehicleServices
      .filter((s) => s.intervalKm && s.intervalKm > 0)
      .map((s) => {
        const nextOdo = s.odometer + (s.intervalKm ?? 0);
        const passed = Math.max(0, activeVehicle.odometer - s.odometer);
        const remaining = nextOdo - activeVehicle.odometer;
        const pct = Math.min(100, Math.round((passed / (s.intervalKm ?? 1)) * 100));
        return {
          id: s.id,
          title: s.title,
          category: s.category,
          nextOdo,
          remaining,
          pct,
          intervalKm: s.intervalKm ?? 0,
        };
      })
      .sort((a, b) => a.remaining - b.remaining);
    return items.slice(0, 4);
  }, [allVehicleServices, activeVehicle.odometer]);

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 pt-4 lg:pt-6 pb-28 lg:pb-12">
      <ContextToolbar />

      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-light-on-background dark:text-dark-on-background">
            Сервіс та обслуговування
          </h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Витрати з міткою «ГБО» автоматично враховуються в режимі «Пальне + ТО».
          </p>
        </div>

        <button
          type="button"
          onClick={() => openQuickAdd('service')}
          className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity"
        >
          <Plus className="w-4 h-4" />
          <span>Додати ТО</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Всього на сервіс
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-1">
            {formatUAH(stats.totalSpent, 0)}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
            {allVehicleServices.length} записів
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Надбавка ТО ГБО
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-tertiary dark:text-dark-tertiary mt-1">
            {formatNum(stats.lpgSurchargePerKm, 2)} ₴/км
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
            +{formatUAH(stats.lpgSurchargePerKm * 100, 0)} / 100 км
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Обслуговування ГБО
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-1">
            {formatUAH(stats.lpgSpent, 0)}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            фільтри, форсунки, карти
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Поточний одометр
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-primary dark:text-dark-primary mt-1">
            {formatKm(activeVehicle.odometer)}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {activeVehicle.name}
          </div>
        </div>
      </div>

      {/* Active Intervals */}
      {trackers.length > 0 && (
        <section className="mb-6">
          <h2 className="font-headline text-base font-bold text-light-on-surface dark:text-dark-on-surface mb-3">
            Інтервали наступного ТО
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {trackers.map((t) => {
              const overdue = t.remaining <= 0;
              const soon = !overdue && t.remaining <= 2000;
              return (
                <div
                  key={t.id}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                        {t.title}
                      </div>
                      <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5">
                        Кожні {formatKm(t.intervalKm)} · Наступне: {formatKm(t.nextOdo)}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                        overdue
                          ? 'text-coral-warn dark:text-dark-error'
                          : soon
                            ? 'text-light-tertiary dark:text-dark-tertiary'
                            : 'text-light-primary dark:text-dark-primary'
                      }`}
                    >
                      {overdue ? `Прострочено ${formatKm(Math.abs(t.remaining))}` : `Через ${formatKm(t.remaining)}`}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        overdue
                          ? 'bg-coral-warn'
                          : soon
                            ? 'bg-amber-fuel'
                            : 'bg-emerald-brand'
                      }`}
                      style={{ width: `${t.pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mb-4 pb-0.5">
        {FILTER_TABS.map((t) => {
          const active = filter === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={`shrink-0 px-3.5 min-h-[38px] rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* History List */}
      {filteredServices.length === 0 ? (
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-8 text-center flex flex-col items-center gap-3">
          <Wrench className="w-8 h-8 text-light-on-surface-variant dark:text-dark-on-surface-variant" />
          <p className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
            Немає записів сервісу у цій категорії
          </p>
          <button
            type="button"
            onClick={() => openQuickAdd('service')}
            className="px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold"
          >
            Додати запис ТО
          </button>
        </div>
      ) : (
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant overflow-hidden">
          {filteredServices.map((entry) => {
            const Icon =
              entry.category === 'lpg'
                ? Flame
                : entry.category === 'engine'
                  ? Settings
                  : Wrench;
            const iconBg =
              entry.category === 'lpg'
                ? 'bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container'
                : 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container';

            return (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-light-surface-container-low/60 dark:hover:bg-dark-surface-container/60 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => openEditService(entry)}
                  className="flex items-start sm:items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      {entry.title}
                    </div>
                    <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span>{CATEGORY_LABELS[entry.category]}</span>
                      <span>·</span>
                      <span>{entry.date}</span>
                      <span>·</span>
                      <span>{formatKm(entry.odometer)}</span>
                      {entry.isLpgSpecific && (
                        <>
                          <span>·</span>
                          <span className="text-light-tertiary dark:text-dark-tertiary font-medium">
                            Впливає на ТО ГБО
                          </span>
                        </>
                      )}
                    </div>
                    {entry.note && (
                      <p className="text-xs text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85 mt-0.5 truncate">
                        {entry.note}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="font-headline text-sm sm:text-base font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    {formatUAH(entry.cost, 0)}
                  </div>
                  {confirmDeleteId === entry.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteService(entry.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 min-h-[34px] rounded-lg bg-coral-warn text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Так
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label="Видалити запис сервісу"
                      onClick={() => setConfirmDeleteId(entry.id)}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-coral-warn hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/40 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
