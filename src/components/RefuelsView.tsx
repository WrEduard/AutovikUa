import { useMemo, useState } from 'react';
import { Droplets, Flame, Fuel, Plus, Trash2 } from 'lucide-react';
import { useActiveStation, useActiveVehicle, useAppStore } from '../store/useAppStore';
import { FuelType } from '../types';
import {
  computeRealFuelStats,
  formatKm,
  formatNum,
  formatUAH,
  getRefuelNetTotal,
} from '../utils/calculations';
import { ContextToolbar } from './ContextToolbar';

type RefuelFilter = 'all' | FuelType;

const FILTER_TABS: Array<{ key: RefuelFilter; label: string }> = [
  { key: 'all', label: 'Всі' },
  { key: 'lpg', label: 'Газ LPG' },
  { key: 'petrol', label: 'Бензин А-95' },
  { key: 'diesel', label: 'Дизель ДП' },
];

export function RefuelsView() {
  const data = useAppStore((s) => s.data);
  const activeVehicle = useActiveVehicle();
  const activeStation = useActiveStation();
  const openQuickAdd = useAppStore((s) => s.openQuickAdd);
  const openEditRefuel = useAppStore((s) => s.openEditRefuel);
  const deleteRefuel = useAppStore((s) => s.deleteRefuel);
  const [filter, setFilter] = useState<RefuelFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const lpgStats = useMemo(
    () => computeRealFuelStats(data.refuels, activeVehicle.id, 'lpg'),
    [data.refuels, activeVehicle.id]
  );
  const petrolStats = useMemo(
    () => computeRealFuelStats(data.refuels, activeVehicle.id, 'petrol'),
    [data.refuels, activeVehicle.id]
  );
  const dieselStats = useMemo(
    () => computeRealFuelStats(data.refuels, activeVehicle.id, 'diesel'),
    [data.refuels, activeVehicle.id]
  );

  const consumptionMap = useMemo(
    () => ({
      ...lpgStats.consumptionById,
      ...petrolStats.consumptionById,
      ...dieselStats.consumptionById,
    }),
    [lpgStats.consumptionById, petrolStats.consumptionById, dieselStats.consumptionById]
  );

  const vehicleRefuels = useMemo(() => {
    return data.refuels
      .filter((r) => r.vehicleId === activeVehicle.id)
      .filter((r) => (filter === 'all' ? true : r.fuelType === filter))
      .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  }, [data.refuels, activeVehicle.id, filter]);

  const monthPrefix = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const summary = useMemo(() => {
    const target = data.refuels.filter(
      (r) =>
        r.vehicleId === activeVehicle.id && (filter === 'all' ? true : r.fuelType === filter)
    );
    const totalLiters = target.reduce((acc, r) => acc + r.liters, 0);
    const totalNet = target.reduce((acc, r) => acc + getRefuelNetTotal(r).netTotal, 0);
    const totalSavings = target.reduce((acc, r) => acc + getRefuelNetTotal(r).totalSavings, 0);
    const monthLiters = target
      .filter((r) => r.date.startsWith(monthPrefix))
      .reduce((acc, r) => acc + r.liters, 0);
    return {
      totalLiters,
      totalNet,
      totalSavings,
      monthLiters,
      avgPrice: totalLiters > 0 ? totalNet / totalLiters : null,
    };
  }, [data.refuels, activeVehicle.id, filter, monthPrefix]);

  const activeRealConsumption =
    filter === 'lpg'
      ? lpgStats.computedConsumption
      : filter === 'petrol'
        ? petrolStats.computedConsumption
        : filter === 'diesel'
          ? dieselStats.computedConsumption
          : lpgStats.computedConsumption ?? petrolStats.computedConsumption;

  const limitLiters = activeVehicle.fuels.lpg.monthlyLimitLiters;
  const limitUsed = lpgStats.currentMonthLiters;
  const limitPct = limitLiters > 0 ? Math.min(100, Math.round((limitUsed / limitLiters) * 100)) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 pt-4 lg:pt-6 pb-28 lg:pb-12">
      <ContextToolbar />

      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-light-on-background dark:text-dark-on-background">
            Журнал заправок
          </h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Реальна витрата обчислюється автоматично між заправками до повного бака.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openQuickAdd('refuel')}
          className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity"
        >
          <Plus className="w-4 h-4" />
          <span>Нова заправка</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Факт витрати
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-primary dark:text-dark-primary mt-1">
            {activeRealConsumption ? `${formatNum(activeRealConsumption, 2)} л` : '—'}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {activeRealConsumption ? 'на 100 км (лог)' : 'Потрібно ≥2 повних'}
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            За цей місяць
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-1">
            {formatNum(summary.monthLiters, 1)} л
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
            Всього: {formatNum(summary.totalLiters, 1)} л
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Витрачено (чистими)
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-1">
            {formatUAH(summary.totalNet, 0)}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
            {summary.avgPrice ? `Середня: ${formatNum(summary.avgPrice, 2)} грн/л` : '—'}
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Знижки та кешбек
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-primary dark:text-dark-primary mt-1">
            {formatUAH(summary.totalSavings, 0)}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            зекономлено на АЗС
          </div>
        </div>
      </div>

      {/* Monthly station limit progress */}
      {activeVehicle.hasLpg && (
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 mb-5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
              Місячний ліміт газу · {activeStation.name}
            </span>
            <span className="font-mono text-xs font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {Math.round(limitUsed)} / {limitLiters} л ({limitPct}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                limitPct >= 90 ? 'bg-coral-warn' : 'bg-emerald-brand'
              }`}
              style={{ width: `${limitPct}%` }}
            />
          </div>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Залишок зі знижкою цього місяця: {Math.max(0, Math.round(limitLiters - limitUsed))} л
          </p>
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

      {/* Refuels List */}
      {vehicleRefuels.length === 0 ? (
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-8 text-center flex flex-col items-center gap-3">
          <Fuel className="w-8 h-8 text-light-on-surface-variant dark:text-dark-on-surface-variant" />
          <p className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
            Немає записів заправок для цього фільтра
          </p>
          <button
            type="button"
            onClick={() => openQuickAdd('refuel')}
            className="px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold"
          >
            Додати першу заправку
          </button>
        </div>
      ) : (
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant overflow-hidden">
          {vehicleRefuels.map((entry) => {
            const totals = getRefuelNetTotal(entry);
            const segConsumption = consumptionMap[entry.id];
            const Icon =
              entry.fuelType === 'lpg' ? Flame : entry.fuelType === 'petrol' ? Fuel : Droplets;
            const iconBg =
              entry.fuelType === 'lpg'
                ? 'bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container'
                : entry.fuelType === 'petrol'
                  ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                  : 'bg-light-surface-container text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant';
            const fuelLabel =
              entry.fuelType === 'lpg'
                ? 'Газ LPG'
                : entry.fuelType === 'petrol'
                  ? 'А-95'
                  : 'Дизель';

            return (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-light-surface-container-low/60 dark:hover:bg-dark-surface-container/60 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => openEditRefuel(entry)}
                  className="flex items-start sm:items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-sm text-light-on-surface dark:text-dark-on-surface">
                        {fuelLabel} · {entry.stationName}
                      </span>
                      {entry.fullTank && (
                        <span className="text-xs text-light-primary dark:text-dark-primary font-medium">
                          · Повний
                        </span>
                      )}
                      {segConsumption && (
                        <span className="text-xs font-mono font-semibold tabular-nums text-light-secondary dark:text-dark-secondary">
                          · {formatNum(segConsumption, 1)} л/100
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span>{entry.date}</span>
                      <span>·</span>
                      <span>{formatKm(entry.odometer)}</span>
                      <span>·</span>
                      <span>{formatNum(entry.liters, 1)} л × {formatNum(totals.effectivePricePerLiter, 2)} ₴</span>
                    </div>
                    {entry.note && (
                      <p className="text-xs text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85 mt-0.5 truncate">
                        {entry.note}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <div className="font-headline text-sm sm:text-base font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                      {formatUAH(totals.netTotal, 0)}
                    </div>
                    {totals.totalSavings > 1 && (
                      <div className="text-[11px] font-semibold tabular-nums text-light-primary dark:text-dark-primary">
                        -{formatUAH(totals.totalSavings, 0)}
                      </div>
                    )}
                  </div>

                  {confirmDeleteId === entry.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteRefuel(entry.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 min-h-[34px] rounded-lg bg-coral-warn text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Так
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label="Видалити заправку"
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
