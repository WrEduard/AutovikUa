import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Droplets,
  Flame,
  Fuel,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  fetchFuelUaSnapshot,
  formatFuelUaDate,
  FuelUaSnapshot,
  loadFuelUaCache,
  loadSelectedFuelRegion,
  matchNetworkEntry,
  resolvePricesForStation,
  saveSelectedFuelRegion,
} from '../services/fuelPrices';
import { useActiveStation, useActiveVehicle, useAppStore } from '../store/useAppStore';
import { CalcMode, FuelType, HorizonKey } from '../types';
import {
  computeFuelComparison,
  formatNum,
  formatUAH,
  FuelComparisonResult,
  getHorizonLabel,
  parseDecimalInput,
} from '../utils/calculations';
import { ContextToolbar } from './ContextToolbar';

function DecimalField({
  label,
  value,
  onChange,
  rightAction,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  rightAction?: React.ReactNode;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2))));
    }
  }, [value, focused]);

  return (
    <label className="flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-board dark:text-dark-on-surface-variant truncate">
          {label}
        </span>
        {rightAction}
      </div>
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          const parsed = parseDecimalInput(draft);
          if (parsed !== null && parsed >= 0) {
            onChange(parsed);
          } else {
            setDraft(String(value));
          }
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const parsed = parseDecimalInput(e.target.value);
          if (parsed !== null && parsed >= 0 && parsed < 500) {
            onChange(parsed);
          }
        }}
        className="w-full min-h-[42px] bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg px-3 py-2 font-mono text-[15px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-brand/50 focus:border-emerald-brand transition-colors"
      />
    </label>
  );
}

function FuelIcon({ type }: { type: FuelType }) {
  if (type === 'lpg') {
    return (
      <span className="w-9 h-9 rounded-lg bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container inline-flex items-center justify-center shrink-0">
        <Flame className="w-5 h-5" aria-hidden="true" />
      </span>
    );
  }
  if (type === 'petrol') {
    return (
      <span className="w-9 h-9 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container inline-flex items-center justify-center shrink-0">
        <Fuel className="w-5 h-5" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="w-9 h-9 rounded-lg bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant inline-flex items-center justify-center shrink-0">
      <Droplets className="w-5 h-5" aria-hidden="true" />
    </span>
  );
}

function FuelCard({
  result,
  isLeader,
  horizonLabel,
  calcMode,
  showServiceNote,
  showWarmupNote,
}: {
  result: FuelComparisonResult;
  isLeader: boolean;
  horizonLabel: string;
  calcMode: CalcMode;
  showServiceNote: boolean;
  showWarmupNote: boolean;
}) {
  const activeVehicle = useActiveVehicle();
  const updateFuelConfig = useAppStore((s) => s.updateFuelConfig);
  const setCalcMode = useAppStore((s) => s.setCalcMode);
  const setStationSheetOpen = useAppStore((s) => s.setStationSheetOpen);
  const theme = useAppStore((s) => s.theme);
  const cfg = activeVehicle.fuels[result.type];

  if (!cfg.enabled) {
    return (
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 opacity-85 hover:opacity-100 transition-opacity">
        <div className="flex items-center gap-3 min-w-0">
          <FuelIcon type={result.type} />
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
              {cfg.label}
            </h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {formatNum(result.effectivePrice, 2)} грн/л · Згорнуто
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={false}
          aria-label={`Увімкнути ${cfg.label}`}
          onClick={() => updateFuelConfig(result.type, { enabled: true })}
          className="relative w-12 h-7 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high p-0.5 flex items-center shrink-0 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-brand"
        >
          <span className="w-6 h-6 rounded-full bg-white dark:bg-dark-on-surface shadow-sm transition-transform" />
        </button>
      </article>
    );
  }

  const limitPct =
    cfg.monthlyLimitLiters > 0
      ? Math.min(100, Math.round((result.currentMonthLiters / cfg.monthlyLimitLiters) * 100))
      : 0;

  const displayedConsumption =
    calcMode === 'theory' ? cfg.plannedConsumption : result.activeConsumption;

  const consumptionChangedFromPlan = result.variancePct;

  const barColor =
    limitPct >= 90
      ? 'bg-coral-warn'
      : result.type === 'lpg'
        ? 'bg-emerald-brand'
        : result.type === 'petrol'
          ? 'bg-petrol-blue'
          : 'bg-slate-board';

  return (
    <article
      className={`bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-4 sm:p-5 flex flex-col gap-4 transition-colors ${
        isLeader
          ? 'border-2 border-emerald-brand dark:border-dark-primary shadow-sm'
          : 'border border-light-outline-variant dark:border-dark-outline-variant'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <FuelIcon type={result.type} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
                {cfg.label}
              </h2>
              {isLeader && (
                <span className="text-xs font-bold text-light-primary dark:text-dark-primary">
                  · Лідер
                </span>
              )}
              {calcMode === 'compare' && Math.abs(consumptionChangedFromPlan) >= 0.1 && (
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    consumptionChangedFromPlan > 0
                      ? 'text-light-tertiary dark:text-dark-tertiary'
                      : 'text-light-primary dark:text-dark-primary'
                  }`}
                >
                  · {consumptionChangedFromPlan > 0 ? '+' : ''}
                  {consumptionChangedFromPlan.toFixed(1)}% до плану
                </span>
              )}
            </div>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5">
              Ефективна: <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">{formatNum(result.effectivePrice, 2)} грн/л</span>
              {result.isLimitExceeded && (
                <span className="text-light-tertiary dark:text-dark-tertiary">
                  {' '}· середньозв. {formatNum(result.weightedPrice, 2)}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div
            className={`font-headline text-xl sm:text-[22px] font-bold tabular-nums leading-tight ${
              isLeader
                ? 'text-light-primary dark:text-dark-primary'
                : 'text-light-on-surface dark:text-dark-on-surface'
            }`}
          >
            {formatUAH(result.horizonCost)}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5">
            {formatNum(result.costPerKm, 2)} грн/км
            {horizonLabel !== '100 км' && ` · за ${horizonLabel}`}
          </div>
        </div>
      </div>

      {/* Inputs */}
      <div className="grid grid-cols-2 gap-3">
        <DecimalField
          label="Стела (грн/л)"
          value={cfg.pumpPrice}
          onChange={(next) => updateFuelConfig(result.type, { pumpPrice: next })}
        />
        <DecimalField
          label="Витрата (л/100)"
          value={Number(displayedConsumption.toFixed(2))}
          onChange={(next) => {
            if (calcMode === 'theory') {
              updateFuelConfig(result.type, { plannedConsumption: next });
            } else {
              updateFuelConfig(result.type, { manualActualConsumption: next });
            }
          }}
          rightAction={
            <button
              type="button"
              onClick={() => setCalcMode(calcMode === 'theory' ? 'compare' : 'theory')}
              className={`text-xs font-semibold underline underline-offset-2 whitespace-nowrap ${
                result.type === 'lpg'
                  ? 'text-light-primary dark:text-dark-primary'
                  : 'text-light-secondary dark:text-dark-secondary'
              }`}
            >
              {calcMode === 'theory'
                ? 'Теорія'
                : result.isUsingRealConsumption
                  ? 'Факт (лог)'
                  : 'Факт'}
            </button>
          }
        />
      </div>

      {/* Extra cost notes when warm-up / service base is active */}
      {(showServiceNote || showWarmupNote) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          {showWarmupNote && (
            <span>
              Прогрів бензином: +{formatUAH(result.costPer100Warmup)} / 100 км
            </span>
          )}
          {showServiceNote && (
            <span>
              Амортизація ТО ГБО: +{formatUAH(result.costPer100Service)} / 100 км
            </span>
          )}
        </div>
      )}

      {/* Interactive discount controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() =>
              updateFuelConfig(result.type, { useInstantDiscount: !cfg.useInstantDiscount })
            }
            className={`px-2.5 min-h-[34px] rounded-full text-xs font-semibold tabular-nums inline-flex items-center gap-1 transition-colors ${
              cfg.useInstantDiscount && cfg.instantDiscount > 0
                ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            {cfg.useInstantDiscount && cfg.instantDiscount > 0 && <Check className="w-3.5 h-3.5" />}
            <span>-{formatNum(cfg.instantDiscount, 2)} грн/л</span>
          </button>

          <button
            type="button"
            onClick={() =>
              updateFuelConfig(result.type, { usePercentDiscount: !cfg.usePercentDiscount })
            }
            className={`px-2.5 min-h-[34px] rounded-full text-xs font-semibold tabular-nums inline-flex items-center gap-1 transition-colors ${
              cfg.usePercentDiscount && cfg.percentDiscount > 0
                ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            {cfg.usePercentDiscount && cfg.percentDiscount > 0 && <Check className="w-3.5 h-3.5" />}
            <span>{cfg.percentDiscount > 0 ? `-${formatNum(cfg.percentDiscount, 1)}%` : '0%'}</span>
          </button>

          <button
            type="button"
            onClick={() => updateFuelConfig(result.type, { useCashback: !cfg.useCashback })}
            className={`px-2.5 min-h-[34px] rounded-full text-xs font-semibold tabular-nums inline-flex items-center gap-1 transition-colors ${
              cfg.useCashback && cfg.cashbackPercent > 0
                ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            {cfg.useCashback && cfg.cashbackPercent > 0 && <Check className="w-3.5 h-3.5" />}
            <span>Кешбек {cfg.cashbackPercent}%</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setStationSheetOpen(true)}
            className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface inline-flex items-center gap-1"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Знижки АЗС</span>
          </button>

          {result.type === 'diesel' && (
            <button
              type="button"
              role="switch"
              aria-checked={true}
              aria-label={`Вимкнути ${cfg.label}`}
              onClick={() => updateFuelConfig(result.type, { enabled: false })}
              className={`relative w-11 h-6 rounded-full p-0.5 flex items-center justify-end transition-colors ${
                theme === 'dark' ? 'bg-dark-primary' : 'bg-emerald-brand'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white dark:bg-dark-on-primary shadow-sm" />
            </button>
          )}
        </div>
      </div>

      {/* Monthly station limit bar (shown primarily for LPG or when current month liters exist) */}
      {(result.type === 'lpg' || result.currentMonthLiters > 0 || result.isLimitExceeded) && (
        <div className="flex flex-col gap-1.5 pt-3 border-t border-light-outline-variant/70 dark:border-dark-outline-variant">
          <div className="flex items-center justify-between text-xs">
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Місячний ліміт АЗС (середньозваж.)
            </span>
            <span className="font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {Math.round(result.currentMonthLiters)} / {cfg.monthlyLimitLiters} л
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColor}`}
              style={{ width: `${limitPct}%` }}
            />
          </div>
          {result.isLimitExceeded && (
            <p className="text-[11px] text-light-tertiary dark:text-dark-tertiary tabular-nums">
              За планом місяця потрібно ~{Math.round(result.requiredMonthlyLiters)} л — частина понад {cfg.monthlyLimitLiters} л рахується за ціною стели.
            </p>
          )}
        </div>
      )}
    </article>
  );
}

const MODE_TABS: Array<{ key: CalcMode; label: string }> = [
  { key: 'theory', label: 'Теорія' },
  { key: 'reality', label: 'Реальність' },
  { key: 'compare', label: 'План vs Факт' },
];

const HORIZON_OPTIONS: Array<{ key: HorizonKey; label: string }> = [
  { key: '100', label: '100 км' },
  { key: 'month', label: 'Місяць' },
  { key: 'year', label: 'Рік' },
  { key: 'custom', label: 'Свій км' },
];

export function CalculatorView() {
  const data = useAppStore((s) => s.data);
  const activeVehicle = useActiveVehicle();
  const activeStation = useActiveStation();
  const setCalcMode = useAppStore((s) => s.setCalcMode);
  const setHorizon = useAppStore((s) => s.setHorizon);
  const setCustomKm = useAppStore((s) => s.setCustomKm);
  const setCostBase = useAppStore((s) => s.setCostBase);
  const setSensitivityPct = useAppStore((s) => s.setSensitivityPct);
  const toggleIncludeWarmup = useAppStore((s) => s.toggleIncludeWarmup);
  const applyPumpPrices = useAppStore((s) => s.applyPumpPrices);
  const showToast = useAppStore((s) => s.showToast);
  const theme = useAppStore((s) => s.theme);

  const [customKmDraft, setCustomKmDraft] = useState(String(data.customKm));
  const [fuelSnapshot, setFuelSnapshot] = useState<FuelUaSnapshot | null>(() => loadFuelUaCache());
  const [regionSlug, setRegionSlug] = useState<string>(() => loadSelectedFuelRegion());
  const [fetchingPrices, setFetchingPrices] = useState(false);

  useEffect(() => {
    setCustomKmDraft(String(data.customKm));
  }, [data.customKm]);

  const sortedRegions = useMemo(() => {
    if (!fuelSnapshot) return [];
    return Object.values(fuelSnapshot.regions).sort((a, b) => a.name.localeCompare(b.name, 'uk'));
  }, [fuelSnapshot]);

  const matchedNetwork = useMemo(
    () => (fuelSnapshot ? matchNetworkEntry(fuelSnapshot, activeStation) : null),
    [fuelSnapshot, activeStation]
  );

  const handleRefreshPumpPrices = async () => {
    if (fetchingPrices) return;
    setFetchingPrices(true);
    try {
      const snapshot = await fetchFuelUaSnapshot(Boolean(fuelSnapshot));
      setFuelSnapshot(snapshot);
      const resolved = resolvePricesForStation(snapshot, activeStation, regionSlug);
      applyPumpPrices(resolved.prices, `${resolved.sourceLabel} · FUEL.UA`);
    } catch {
      showToast('Не вдалося отримати ціни з FUEL.UA. Спробуйте пізніше.', 'error');
    } finally {
      setFetchingPrices(false);
    }
  };

  const handleRegionChange = (nextSlug: string) => {
    setRegionSlug(nextSlug);
    saveSelectedFuelRegion(nextSlug);
  };

  // Primary comparison (without sensitivity stress)
  const baseComparison = useMemo(
    () =>
      computeFuelComparison({
        vehicle: activeVehicle,
        refuels: data.refuels,
        services: data.services,
        calcMode: data.calcMode,
        horizon: data.horizon,
        customKm: data.customKm,
        costBase: data.costBase,
        sensitivityPct: 0,
        includeWarmupInLpg: data.includeWarmupInLpg,
      }),
    [
      activeVehicle,
      data.refuels,
      data.services,
      data.calcMode,
      data.horizon,
      data.customKm,
      data.costBase,
      data.includeWarmupInLpg,
    ]
  );

  // Stressed comparison driven by sensitivity slider
  const stressedComparison = useMemo(
    () =>
      computeFuelComparison({
        vehicle: activeVehicle,
        refuels: data.refuels,
        services: data.services,
        calcMode: data.calcMode,
        horizon: data.horizon,
        customKm: data.customKm,
        costBase: data.costBase,
        sensitivityPct: data.sensitivityPct,
        includeWarmupInLpg: data.includeWarmupInLpg,
      }),
    [
      activeVehicle,
      data.refuels,
      data.services,
      data.calcMode,
      data.horizon,
      data.customKm,
      data.costBase,
      data.sensitivityPct,
      data.includeWarmupInLpg,
    ]
  );

  const horizonLabel = getHorizonLabel(data.horizon, baseComparison.horizonKm);
  const stressedLpg = stressedComparison.results.find((r) => r.type === 'lpg')!;
  const stressedBestNonLpg = stressedComparison.results
    .filter((r) => r.type !== 'lpg' && r.enabled)
    .sort((a, b) => a.horizonCost - b.horizonCost)[0];
  const stressedDiff = stressedBestNonLpg
    ? stressedLpg.horizonCost - stressedBestNonLpg.horizonCost
    : 0;

  const chartData = baseComparison.results
    .filter((r) => r.enabled)
    .map((r) => ({
      name: r.type === 'lpg' ? 'Газ' : r.type === 'petrol' ? 'А-95' : 'ДП',
      cost: Number(r.horizonCost.toFixed(0)),
      color:
        r.type === 'lpg'
          ? theme === 'dark'
            ? '#4ADE80'
            : '#16A34A'
          : r.type === 'petrol'
            ? theme === 'dark'
              ? '#38BDF8'
              : '#0284C7'
            : '#64748B',
    }));

  const summaryCard = (
    <div className="bg-light-inverse-surface dark:bg-dark-surface-container-high text-light-inverse-on-surface dark:text-dark-on-surface rounded-2xl p-4 sm:p-5 shadow-lg border border-white/10 dark:border-dark-outline-variant flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-semibold text-white/90 dark:text-dark-on-surface flex items-center gap-1.5">
          {baseComparison.leader ? (
            <>
              <span className="text-dark-primary">●</span>
              Вигідніше: {baseComparison.leader.label}
            </>
          ) : (
            'Увімкніть хоча б один вид пального'
          )}
        </span>

        {data.calcMode === 'compare' && (
          <span className="text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container">
            План vs Факт {baseComparison.planVsFactPct >= 0 ? '+' : ''}
            {baseComparison.planVsFactPct.toFixed(1)}%
          </span>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-3">
        <div className="font-headline text-xl sm:text-2xl font-bold tabular-nums leading-tight">
          Економія {formatUAH(baseComparison.savingsPerHorizon)}
          <span className="text-xs font-body font-normal opacity-75 ml-1.5">
            / {horizonLabel}
          </span>
        </div>
        <span className="text-xs font-semibold tabular-nums opacity-90 whitespace-nowrap">
          {formatNum(baseComparison.savingsPerKm, 2)} грн/км
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/15 dark:border-dark-outline-variant">
        <span className="text-xs opacity-75">База розрахунку:</span>
        <div className="inline-flex rounded-lg bg-white/10 dark:bg-dark-surface-container p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setCostBase('fuel')}
            className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
              data.costBase === 'fuel'
                ? 'bg-emerald-brand text-white dark:bg-dark-primary dark:text-dark-on-primary'
                : 'opacity-80 hover:opacity-100'
            }`}
          >
            Тільки пальне
          </button>
          <button
            type="button"
            onClick={() => setCostBase('fuel_service')}
            className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
              data.costBase === 'fuel_service'
                ? 'bg-emerald-brand text-white dark:bg-dark-primary dark:text-dark-on-primary'
                : 'opacity-80 hover:opacity-100'
            }`}
          >
            Пальне + ТО
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 pt-4 lg:pt-6 pb-24 lg:pb-12">
      <ContextToolbar />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
        {/* Main calculator column */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-4">
          {/* Desktop heading */}
          <div className="hidden lg:block mb-1">
            <h1 className="font-display text-2xl font-bold text-light-on-background dark:text-dark-on-background">
              Калькулятор вартості поїздки
            </h1>
            <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              Порівняння фактичної та планової вартості пального з урахуванням знижок АЗС, лімітів і сервісу ГБО.
            </p>
          </div>

          {/* Mode Segmented Control */}
          <div
            role="tablist"
            aria-label="Режим розрахунку"
            className="grid grid-cols-3 p-1 bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-xl border border-light-outline-variant dark:border-dark-outline-variant"
          >
            {MODE_TABS.map((tab) => {
              const selected = data.calcMode === tab.key;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setCalcMode(tab.key)}
                  className={`min-h-[40px] px-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                    selected
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-sm'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Horizon Chips + optional warm-up toggle */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {HORIZON_OPTIONS.map((opt) => {
                const active = data.horizon === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setHorizon(opt.key)}
                    className={`shrink-0 px-3.5 min-h-[38px] rounded-full text-xs sm:text-sm font-semibold tabular-nums transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {activeVehicle.hasLpg && (
              <button
                type="button"
                onClick={toggleIncludeWarmup}
                className={`text-xs font-semibold px-3 min-h-[36px] rounded-full transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                  data.includeWarmupInLpg
                    ? 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {data.includeWarmupInLpg && <Check className="w-3.5 h-3.5" />}
                <span>Прогрів бензином ({activeVehicle.lpgWarmupPetrolPer100} л/100)</span>
              </button>
            )}
          </div>

          {data.horizon === 'custom' && (
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-4 py-3 flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                Власна дистанція поїздки (км)
              </span>
              <input
                type="number"
                min={1}
                max={500000}
                value={customKmDraft}
                onChange={(e) => {
                  setCustomKmDraft(e.target.value);
                  const val = Number.parseInt(e.target.value, 10);
                  if (Number.isFinite(val) && val >= 1) {
                    setCustomKm(val);
                  }
                }}
                className="w-28 min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-right text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-brand/50"
              />
            </div>
          )}

          {/* Live Pump Prices Strip (FUEL.UA Open Data) */}
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 flex-wrap">
            <div className="flex items-center gap-2 min-w-0 flex-wrap text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                Ціни стели
              </span>
              <span className="opacity-80">
                {matchedNetwork
                  ? `(${matchedNetwork.name})`
                  : regionSlug && fuelSnapshot?.regions[regionSlug]
                    ? `(${fuelSnapshot.regions[regionSlug].name})`
                    : '(авто за АЗС)'}
              </span>
              <span aria-hidden="true" className="opacity-40">·</span>
              <span>
                Дані:{' '}
                <a
                  href="https://fuel.ua/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-light-primary dark:text-dark-primary underline underline-offset-2 hover:opacity-80"
                >
                  FUEL.UA
                </a>
                {fuelSnapshot?.asof && (
                  <span className="ml-1 tabular-nums opacity-75">
                    {formatFuelUaDate(fuelSnapshot.asof)}
                  </span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {sortedRegions.length > 0 && !matchedNetwork && (
                <select
                  value={regionSlug}
                  onChange={(e) => handleRegionChange(e.target.value)}
                  aria-label="Область для середніх цін"
                  className="min-h-[34px] px-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-xs font-medium text-light-on-surface dark:text-dark-on-surface max-w-[165px]"
                >
                  <option value="">Вся Україна</option>
                  {sortedRegions.map((reg) => (
                    <option key={reg.slug} value={reg.slug}>
                      {reg.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={handleRefreshPumpPrices}
                disabled={fetchingPrices}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${fetchingPrices ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{fetchingPrices ? 'Оновлення…' : 'Оновити ціни'}</span>
              </button>
            </div>
          </div>

          {/* Fuel Cards */}
          <div className="flex flex-col gap-3.5">
            {baseComparison.results.map((result) => (
              <FuelCard
                key={result.type}
                result={result}
                isLeader={baseComparison.leader?.type === result.type}
                horizonLabel={horizonLabel}
                calcMode={data.calcMode}
                showServiceNote={data.costBase === 'fuel_service' && result.type === 'lpg' && result.costPer100Service > 0}
                showWarmupNote={data.includeWarmupInLpg && result.type === 'lpg' && result.costPer100Warmup > 0}
              />
            ))}
          </div>

          {/* Mobile summary card placed cleanly inline so it never overlaps content */}
          <div className="lg:hidden">{summaryCard}</div>

          {/* Sensitivity Slider Card */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                {data.sensitivityPct > 0
                  ? `Зміна ціни газу: +${data.sensitivityPct}%`
                  : data.sensitivityPct < 0
                    ? `Зміна ціни газу: ${data.sensitivityPct}%`
                    : 'Зміна ціни газу: 0%'}
              </span>
              <span
                className={`font-mono text-sm font-semibold tabular-nums ${
                  data.sensitivityPct < 0
                    ? 'text-light-primary dark:text-dark-primary'
                    : data.sensitivityPct > 0
                      ? 'text-light-tertiary dark:text-dark-tertiary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {formatNum(stressedLpg.effectivePrice, 2)} грн/л
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <input
                type="range"
                min={-60}
                max={60}
                step={1}
                value={data.sensitivityPct}
                onChange={(e) => setSensitivityPct(Number(e.target.value))}
                aria-label="Зміна ціни газу у відсотках"
                className="w-full autovik-range"
              />
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span>-60%</span>
                <button
                  type="button"
                  onClick={() => setSensitivityPct(0)}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    data.sensitivityPct === 0
                      ? 'font-semibold text-light-on-surface dark:text-dark-on-surface'
                      : 'hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer underline-offset-2 hover:underline'
                  }`}
                >
                  0%
                </button>
                <span>+60%</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs tabular-nums flex-wrap">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Зсув лідера:{' '}
                <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {stressedComparison.leader?.type === 'lpg'
                    ? 'Газ залишається #1'
                    : `Перемагає ${stressedComparison.leader?.label ?? '—'}`}
                </span>
                {baseComparison.breakEvenLpgIncreasePct !== null && (
                  <span className="ml-1.5 opacity-80">
                    (межа вигоди: {baseComparison.breakEvenLpgIncreasePct > 0 ? '+' : ''}
                    {baseComparison.breakEvenLpgIncreasePct}%
                    {baseComparison.breakEvenLpgPumpPrice !== null
                      ? `, стела ${formatNum(baseComparison.breakEvenLpgPumpPrice, 2)} грн/л`
                      : ''}
                    )
                  </span>
                )}
              </span>

              <span
                className={`font-semibold ${
                  stressedDiff <= 0
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-coral-warn dark:text-dark-error'
                }`}
              >
                {stressedDiff <= 0 ? '-' : '+'}
                {formatUAH(Math.abs(stressedDiff))} / {horizonLabel}
              </span>
            </div>
          </section>
        </div>

        {/* Desktop sticky right-hand summary & chart */}
        <aside className="hidden lg:flex lg:col-span-5 xl:col-span-4 flex-col gap-5 sticky top-24">
          {summaryCard}

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-4">
            <div>
              <h2 className="font-headline text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                Порівняння витрат за {horizonLabel}
              </h2>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
                Дистанція: {baseComparison.horizonKm.toLocaleString('uk-UA')} км
                {data.costBase === 'fuel_service' ? ' · включено ТО ГБО' : ' · тільки пальне'}
              </p>
            </div>

            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: theme === 'dark' ? '#94A3B8' : '#475569', fontSize: 12, fontWeight: 600 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: theme === 'dark' ? '#94A3B8' : '#64748B', fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(val) => [formatUAH(Number(val ?? 0), 0), 'Вартість']}
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#172436' : '#FFFFFF',
                      borderColor: theme === 'dark' ? '#293B52' : '#CBD5E1',
                      borderRadius: '10px',
                      color: theme === 'dark' ? '#F1F5F9' : '#0F172A',
                      fontSize: '12px',
                    }}
                    cursor={{ fill: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                  />
                  <Bar dataKey="cost" radius={[8, 8, 0, 0]} maxBarSize={56}>
                    {chartData.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-3 border-t border-light-outline-variant/70 dark:border-dark-outline-variant grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Річна економія
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-light-primary dark:text-dark-primary mt-0.5">
                  {formatUAH(baseComparison.savingsPerKm * activeVehicle.monthlyKm * 12, 0)}
                </div>
              </div>
              <div>
                <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ТО ГБО (з журналу)
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
                  {formatNum(baseComparison.lpgServiceSurchargePerKm, 2)} грн/км
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
