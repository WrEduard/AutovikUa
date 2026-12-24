import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchFuelUaSnapshot,
  loadSelectedFuelRegion,
  resolvePricesForStation,
} from '../../services/fuelPrices';
import { useActiveStation, useActiveVehicle, useAppStore } from '../../store/useAppStore';
import { FuelType, RefuelEntry, ServiceCategory, ServiceEntry, Vehicle } from '../../types';
import {
  formatNum,
  formatUAH,
  getDiscountedPricePerLiter,
  parseDecimalInput,
} from '../../utils/calculations';
import { SheetModal } from './SheetModal';

function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLatestOdometer(
  vehicle: Vehicle,
  refuels: RefuelEntry[],
  services: ServiceEntry[]
): number {
  let max = Number.isFinite(vehicle.odometer) ? vehicle.odometer : 0;
  for (const r of refuels) {
    if (r.vehicleId === vehicle.id && Number.isFinite(r.odometer) && r.odometer > max) {
      max = r.odometer;
    }
  }
  for (const s of services) {
    if (s.vehicleId === vehicle.id && Number.isFinite(s.odometer) && s.odometer > max) {
      max = s.odometer;
    }
  }
  return max;
}

function getLatestRefuelForFuel(
  refuels: RefuelEntry[],
  vehicleId: string,
  fuelType: FuelType
): RefuelEntry | null {
  let best: RefuelEntry | null = null;
  for (const r of refuels) {
    if (r.vehicleId !== vehicleId || r.fuelType !== fuelType) continue;
    if (
      !best ||
      r.date > best.date ||
      (r.date === best.date && r.odometer > best.odometer) ||
      (r.date === best.date && r.odometer === best.odometer && r.id > best.id)
    ) {
      best = r;
    }
  }
  return best;
}

function getLatestService(
  services: ServiceEntry[],
  vehicleId: string,
  category?: ServiceCategory
): ServiceEntry | null {
  let best: ServiceEntry | null = null;
  for (const s of services) {
    if (s.vehicleId !== vehicleId) continue;
    if (category && s.category !== category) continue;
    if (
      !best ||
      s.date > best.date ||
      (s.date === best.date && s.odometer > best.odometer) ||
      (s.date === best.date && s.odometer === best.odometer && s.id > best.id)
    ) {
      best = s;
    }
  }
  return best;
}

export function QuickAddSheet() {
  const data = useAppStore((s) => s.data);
  const activeVehicle = useActiveVehicle();
  const activeStation = useActiveStation();
  const quickAddOpen = useAppStore((s) => s.quickAddOpen);
  const quickAddMode = useAppStore((s) => s.quickAddMode);
  const editingRefuel = useAppStore((s) => s.editingRefuel);
  const editingService = useAppStore((s) => s.editingService);
  const closeQuickAdd = useAppStore((s) => s.closeQuickAdd);
  const addRefuel = useAppStore((s) => s.addRefuel);
  const updateRefuel = useAppStore((s) => s.updateRefuel);
  const addService = useAppStore((s) => s.addService);
  const updateService = useAppStore((s) => s.updateService);
  const showToast = useAppStore((s) => s.showToast);

  const [tab, setTab] = useState<'refuel' | 'service'>('refuel');
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [livePriceSource, setLivePriceSource] = useState<string | null>(null);

  // Refuel form state
  const [fuelType, setFuelType] = useState<FuelType>('lpg');
  const [date, setDate] = useState(todayISO());
  const [odometer, setOdometer] = useState('');
  const [liters, setLiters] = useState('');
  const [stationName, setStationName] = useState(activeStation.name);
  const [pumpPrice, setPumpPrice] = useState('');
  const [instantDiscount, setInstantDiscount] = useState('');
  const [percentDiscount, setPercentDiscount] = useState('');
  const [cashbackPercent, setCashbackPercent] = useState('');
  const [fullTank, setFullTank] = useState(true);
  const [refuelNote, setRefuelNote] = useState('');

  // Service form state
  const [srvCategory, setSrvCategory] = useState<ServiceCategory>('lpg');
  const [srvTitle, setSrvTitle] = useState('');
  const [srvDate, setSrvDate] = useState(todayISO());
  const [srvOdometer, setSrvOdometer] = useState('');
  const [srvCost, setSrvCost] = useState('');
  const [srvInterval, setSrvInterval] = useState('10000');
  const [srvIsLpg, setSrvIsLpg] = useState(true);
  const [srvNote, setSrvNote] = useState('');
  const srvCostTouchedRef = useRef(false);

  const latestOdometer = useMemo(
    () => getLatestOdometer(activeVehicle, data.refuels, data.services),
    [activeVehicle, data.refuels, data.services]
  );

  const applyFuelDefaults = (ft: FuelType, vehicle: Vehicle, refuels: RefuelEntry[], fallbackStationName: string) => {
    const prev = getLatestRefuelForFuel(refuels, vehicle.id, ft);
    const cfg = vehicle.fuels[ft];
    if (prev) {
      setStationName(prev.stationName);
      setPumpPrice(String(prev.pumpPrice));
      setInstantDiscount(String(prev.instantDiscount));
      setPercentDiscount(String(prev.percentDiscount));
      setCashbackPercent(String(prev.cashbackPercent));
    } else {
      setStationName(fallbackStationName);
      setPumpPrice(String(cfg.pumpPrice));
      setInstantDiscount(String(cfg.useInstantDiscount ? cfg.instantDiscount : 0));
      setPercentDiscount(String(cfg.usePercentDiscount ? cfg.percentDiscount : 0));
      setCashbackPercent(String(cfg.useCashback ? cfg.cashbackPercent : 0));
    }
  };

  useEffect(() => {
    if (!quickAddOpen) return;
    const state = useAppStore.getState();
    const vehicle =
      state.data.vehicles.find((v) => v.id === state.data.activeVehicleId) ??
      state.data.vehicles[0];
    const station =
      state.data.stations.find((s) => s.id === state.data.activeStationId) ??
      state.data.stations[0];
    const odo = getLatestOdometer(vehicle, state.data.refuels, state.data.services);

    setTab(quickAddMode);
    srvCostTouchedRef.current = false;
    setLivePriceSource(null);

    if (editingRefuel) {
      setFuelType(editingRefuel.fuelType);
      setDate(editingRefuel.date);
      setOdometer(String(editingRefuel.odometer));
      setLiters(String(editingRefuel.liters));
      setStationName(editingRefuel.stationName);
      setPumpPrice(String(editingRefuel.pumpPrice));
      setInstantDiscount(String(editingRefuel.instantDiscount));
      setPercentDiscount(String(editingRefuel.percentDiscount));
      setCashbackPercent(String(editingRefuel.cashbackPercent));
      setFullTank(editingRefuel.fullTank);
      setRefuelNote(editingRefuel.note ?? '');
    } else {
      const defFuel: FuelType = vehicle.hasLpg ? 'lpg' : 'petrol';
      setFuelType(defFuel);
      setDate(todayISO());
      setOdometer(String(odo));
      setLiters(defFuel === 'lpg' ? '32' : '40');
      applyFuelDefaults(defFuel, vehicle, state.data.refuels, station.name);
      setFullTank(true);
      setRefuelNote('');
    }

    if (editingService) {
      setSrvCategory(editingService.category);
      setSrvTitle(editingService.title);
      setSrvDate(editingService.date);
      setSrvOdometer(String(editingService.odometer));
      setSrvCost(String(editingService.cost));
      setSrvInterval(editingService.intervalKm ? String(editingService.intervalKm) : '');
      setSrvIsLpg(editingService.isLpgSpecific);
      setSrvNote(editingService.note ?? '');
    } else {
      const defCategory: ServiceCategory = vehicle.hasLpg ? 'lpg' : 'engine';
      const prevSrv =
        getLatestService(state.data.services, vehicle.id, defCategory) ??
        getLatestService(state.data.services, vehicle.id);
      setSrvCategory(defCategory);
      setSrvTitle('');
      setSrvDate(todayISO());
      setSrvOdometer(String(odo));
      setSrvCost(prevSrv ? String(prevSrv.cost) : '');
      setSrvInterval(prevSrv?.intervalKm ? String(prevSrv.intervalKm) : '10000');
      setSrvIsLpg(vehicle.hasLpg);
      setSrvNote('');
    }
  }, [quickAddOpen, quickAddMode, editingRefuel, editingService]);

  const handleFuelTypeChange = (next: FuelType) => {
    setFuelType(next);
    if (!editingRefuel) {
      applyFuelDefaults(next, activeVehicle, data.refuels, activeStation.name);
    }
  };

  const handleStationQuickPick = (name: string) => {
    setStationName(name);
    setLivePriceSource(null);
    const preset = data.stations.find((s) => s.name === name);
    if (preset) {
      setInstantDiscount(String(preset.instantDiscount[fuelType]));
      setPercentDiscount(String(preset.percentDiscount));
      setCashbackPercent(String(preset.cashbackPercent));
    }
  };

  const handleFetchLivePrice = async () => {
    if (fetchingPrice) return;
    setFetchingPrice(true);
    try {
      const snapshot = await fetchFuelUaSnapshot(false);
      const stationObj = data.stations.find((s) => s.name === stationName) ?? stationName;
      const resolved = resolvePricesForStation(snapshot, stationObj, loadSelectedFuelRegion());
      const nextPrice = resolved.prices[fuelType];
      if (typeof nextPrice === 'number' && nextPrice > 0) {
        setPumpPrice(String(nextPrice));
        setLivePriceSource(resolved.sourceLabel);
      } else {
        showToast('Ціну для цього пального не знайдено на FUEL.UA', 'info');
      }
    } catch {
      showToast('Не вдалося отримати ціну з FUEL.UA', 'error');
    } finally {
      setFetchingPrice(false);
    }
  };

  const parsedLiters = parseDecimalInput(liters) ?? 0;
  const parsedPump = parseDecimalInput(pumpPrice) ?? 0;
  const parsedInst = parseDecimalInput(instantDiscount) ?? 0;
  const parsedPct = parseDecimalInput(percentDiscount) ?? 0;
  const parsedCb = parseDecimalInput(cashbackPercent) ?? 0;

  const gross = parsedLiters * parsedPump;
  const effNoCb = getDiscountedPricePerLiter(parsedPump, parsedInst, parsedPct, parsedCb, false);
  const effWithCb = getDiscountedPricePerLiter(parsedPump, parsedInst, parsedPct, parsedCb, true);
  const pumpPayable = parsedLiters * effNoCb;
  const netTotal = parsedLiters * effWithCb;
  const totalSavings = gross - netTotal;

  const submitRefuel = (e: React.FormEvent) => {
    e.preventDefault();
    const odoVal = Math.round(parseDecimalInput(odometer) ?? activeVehicle.odometer);
    if (parsedLiters <= 0 || parsedPump <= 0) return;

    const payload = {
      vehicleId: activeVehicle.id,
      fuelType,
      date,
      odometer: odoVal,
      liters: parsedLiters,
      stationName: stationName.trim() || activeStation.name,
      pumpPrice: parsedPump,
      instantDiscount: parsedInst,
      percentDiscount: parsedPct,
      cashbackPercent: parsedCb,
      fullTank,
      note: refuelNote.trim() || undefined,
    };

    if (editingRefuel) {
      updateRefuel({ ...payload, id: editingRefuel.id });
    } else {
      addRefuel(payload);
    }
    closeQuickAdd();
  };

  const submitService = (e: React.FormEvent) => {
    e.preventDefault();
    const costVal = parseDecimalInput(srvCost) ?? 0;
    const odoVal = Math.round(parseDecimalInput(srvOdometer) ?? activeVehicle.odometer);
    const intervalVal = parseDecimalInput(srvInterval);
    if (!srvTitle.trim() || costVal <= 0) return;

    const payload = {
      vehicleId: activeVehicle.id,
      category: srvCategory,
      title: srvTitle.trim(),
      date: srvDate,
      odometer: odoVal,
      cost: costVal,
      intervalKm: intervalVal && intervalVal > 0 ? Math.round(intervalVal) : undefined,
      isLpgSpecific: srvIsLpg,
      note: srvNote.trim() || undefined,
    };

    if (editingService) {
      updateService({ ...payload, id: editingService.id });
    } else {
      addService(payload);
    }
    closeQuickAdd();
  };

  const isEditing = Boolean(editingRefuel || editingService);

  return (
    <SheetModal
      open={quickAddOpen}
      onClose={closeQuickAdd}
      title={
        editingRefuel
          ? 'Редагувати заправку'
          : editingService
            ? 'Редагувати запис ТО'
            : 'Новий запис'
      }
      subtitle={`${activeVehicle.name} · одометр ${latestOdometer.toLocaleString('uk-UA')} км`}
    >
      {!isEditing && (
        <div className="grid grid-cols-2 p-1 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant mb-4">
          <button
            type="button"
            onClick={() => setTab('refuel')}
            className={`min-h-[38px] rounded-lg text-sm font-semibold transition-all ${
              tab === 'refuel'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            Заправка
          </button>
          <button
            type="button"
            onClick={() => setTab('service')}
            className={`min-h-[38px] rounded-lg text-sm font-semibold transition-all ${
              tab === 'service'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            Сервіс / ТО
          </button>
        </div>
      )}

      {tab === 'refuel' ? (
        <form onSubmit={submitRefuel} className="flex flex-col gap-3.5">
          {/* Fuel type selector */}
          <div className="grid grid-cols-3 gap-2">
            {(['lpg', 'petrol', 'diesel'] as FuelType[]).map((ft) => (
              <button
                key={ft}
                type="button"
                onClick={() => handleFuelTypeChange(ft)}
                className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors ${
                  fuelType === ft
                    ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border-emerald-brand dark:border-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                {ft === 'lpg' ? 'Газ LPG' : ft === 'petrol' ? 'А-95' : 'Дизель ДП'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Дата
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Одометр (км)
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={odometer}
                onChange={(e) => setOdometer(e.target.value)}
                required
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Літри
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={liters}
                onChange={(e) => setLiters(e.target.value)}
                placeholder="32.0"
                required
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="flex items-center justify-between gap-1 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span>Ціна стели (грн/л)</span>
                <button
                  type="button"
                  onClick={handleFetchLivePrice}
                  disabled={fetchingPrice}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:opacity-80 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${fetchingPrice ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>FUEL.UA</span>
                </button>
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={pumpPrice}
                onChange={(e) => {
                  setLivePriceSource(null);
                  setPumpPrice(e.target.value);
                }}
                placeholder="56.90"
                required
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
              {livePriceSource && (
                <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {livePriceSource} · Дані:{' '}
                  <a
                    href="https://fuel.ua/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-light-primary dark:text-dark-primary"
                  >
                    FUEL.UA
                  </a>
                </span>
              )}
            </label>
          </div>

          {/* Station quick select */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              АЗС (автопідстановка знижки)
            </span>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {data.stations.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleStationQuickPick(st.name)}
                  className={`shrink-0 px-3 min-h-[34px] rounded-full text-xs font-semibold border transition-colors ${
                    stationName === st.name
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-transparent'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {st.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Знижка (грн/л)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={instantDiscount}
                onChange={(e) => setInstantDiscount(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Знижка (%)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={percentDiscount}
                onChange={(e) => setPercentDiscount(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Кешбек (%)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={cashbackPercent}
                onChange={(e) => setCashbackPercent(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={fullTank}
              onChange={(e) => setFullTank(e.target.checked)}
              className="w-5 h-5 rounded border-light-outline-variant text-emerald-brand focus:ring-emerald-brand"
            />
            <span className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
              Заправка до повного бака (для точного розрахунку витрати)
            </span>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Нотатка (необов&apos;язково)
            </span>
            <input
              type="text"
              value={refuelNote}
              onChange={(e) => setRefuelNote(e.target.value)}
              placeholder="Наприклад: траса до Львова"
              className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          {/* Live summary preview */}
          <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex items-center justify-between gap-3">
            <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              <div>До сплати на касі: {formatUAH(pumpPayable)}</div>
              <div className="text-light-primary dark:text-dark-primary font-semibold mt-0.5">
                Ефективна ціна: {formatNum(effWithCb, 2)} грн/л · економія {formatUAH(totalSavings)}
              </div>
            </div>
            <div className="font-headline text-lg font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface shrink-0">
              {formatUAH(netTotal, 0)}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-bold hover:opacity-95 active:scale-[0.99] transition-all mt-1"
          >
            {editingRefuel ? 'Оновити заправку' : 'Зберегти заправку'}
          </button>
        </form>
      ) : (
        <form onSubmit={submitService} className="flex flex-col gap-3.5">
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { k: 'lpg', l: 'ГБО' },
                { k: 'engine', l: 'Двигун' },
                { k: 'chassis', l: 'Ходова' },
                { k: 'other', l: 'Інше' },
              ] as Array<{ k: ServiceCategory; l: string }>
            ).map((c) => (
              <button
                key={c.k}
                type="button"
                onClick={() => {
                  setSrvCategory(c.k);
                  if (c.k === 'lpg') setSrvIsLpg(true);
                  if (!editingService && !srvCostTouchedRef.current) {
                    const prevCat = getLatestService(data.services, activeVehicle.id, c.k);
                    if (prevCat) {
                      setSrvCost(String(prevCat.cost));
                      if (prevCat.intervalKm) setSrvInterval(String(prevCat.intervalKm));
                    }
                  }
                }}
                className={`min-h-[38px] rounded-xl text-xs font-semibold border transition-colors ${
                  srvCategory === c.k
                    ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border-emerald-brand dark:border-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                {c.l}
              </button>
            ))}
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Робота / запчастини
            </span>
            <input
              type="text"
              value={srvTitle}
              onChange={(e) => setSrvTitle(e.target.value)}
              placeholder="Наприклад: Заміна газових фільтрів"
              required
              className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Дата
              </span>
              <input
                type="date"
                value={srvDate}
                onChange={(e) => setSrvDate(e.target.value)}
                required
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Вартість (₴)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={srvCost}
                onChange={(e) => {
                  srvCostTouchedRef.current = true;
                  setSrvCost(e.target.value);
                }}
                placeholder="1450"
                required
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Одометр (км)
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={srvOdometer}
                onChange={(e) => setSrvOdometer(e.target.value)}
                required
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Інтервал ТО (км)
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={srvInterval}
                onChange={(e) => setSrvInterval(e.target.value)}
                placeholder="10000"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={srvIsLpg}
              onChange={(e) => setSrvIsLpg(e.target.checked)}
              className="w-5 h-5 rounded border-light-outline-variant text-emerald-brand focus:ring-emerald-brand"
            />
            <span className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
              Специфічні витрати ГБО (впливають на окупність і «Пальне + ТО»)
            </span>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Нотатка (необов&apos;язково)
            </span>
            <input
              type="text"
              value={srvNote}
              onChange={(e) => setSrvNote(e.target.value)}
              placeholder="Назва СТО або артикули"
              className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-bold hover:opacity-95 active:scale-[0.99] transition-all mt-1"
          >
            {editingService ? 'Оновити запис ТО' : 'Зберегти запис ТО'}
          </button>
        </form>
      )}
    </SheetModal>
  );
}
