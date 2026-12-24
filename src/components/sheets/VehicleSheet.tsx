import { useState } from 'react';
import { Car, Check, Plus, Trash2 } from 'lucide-react';
import { useActiveVehicle, useAppStore } from '../../store/useAppStore';
import { Vehicle } from '../../types';
import { formatKm, parseDecimalInput } from '../../utils/calculations';
import { SheetModal } from './SheetModal';

export function VehicleSheet() {
  const data = useAppStore((s) => s.data);
  const activeVehicle = useActiveVehicle();
  const vehicleSheetOpen = useAppStore((s) => s.vehicleSheetOpen);
  const setVehicleSheetOpen = useAppStore((s) => s.setVehicleSheetOpen);
  const selectVehicle = useAppStore((s) => s.selectVehicle);
  const addVehicle = useAppStore((s) => s.addVehicle);
  const updateVehicle = useAppStore((s) => s.updateVehicle);
  const deleteVehicle = useAppStore((s) => s.deleteVehicle);

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [hasLpg, setHasLpg] = useState(true);
  const [odometer, setOdometer] = useState('120000');
  const [monthlyKm, setMonthlyKm] = useState('1200');
  const [lpgCons, setLpgCons] = useState('10.5');
  const [petrolCons, setPetrolCons] = useState('8.2');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const odoVal = Math.round(parseDecimalInput(odometer) ?? 0);
    const mKmVal = Math.round(parseDecimalInput(monthlyKm) ?? 1000);
    const lpgVal = parseDecimalInput(lpgCons) ?? 10.5;
    const petVal = parseDecimalInput(petrolCons) ?? 8.2;

    const newCar: Vehicle = {
      id: `car-${Date.now()}`,
      name: name.trim(),
      fuelSystemLabel: hasLpg ? 'ГБО' : 'А-95',
      odometer: odoVal,
      monthlyKm: mKmVal,
      hasLpg,
      lpgInstallCost: 28000,
      lpgRegistrationCost: 2500,
      lpgInstallOdometer: odoVal,
      lpgWarmupPetrolPer100: 0.35,
      lpgMaintenanceSurchargePerKm: 0.14,
      fuels: {
        lpg: {
          ...activeVehicle.fuels.lpg,
          plannedConsumption: lpgVal,
          manualActualConsumption: lpgVal,
          enabled: hasLpg,
        },
        petrol: {
          ...activeVehicle.fuels.petrol,
          plannedConsumption: petVal,
          manualActualConsumption: petVal,
          enabled: true,
        },
        diesel: {
          ...activeVehicle.fuels.diesel,
          enabled: false,
        },
      },
    };
    addVehicle(newCar);
    setCreating(false);
    setName('');
    setVehicleSheetOpen(false);
  };

  return (
    <SheetModal
      open={vehicleSheetOpen}
      onClose={() => {
        setCreating(false);
        setVehicleSheetOpen(false);
      }}
      title="Гараж автомобілів"
      subtitle="Оберіть авто або додайте нове з власним профілем витрат"
    >
      {!creating ? (
        <div className="flex flex-col gap-3">
          {data.vehicles.map((v) => {
            const active = v.id === activeVehicle.id;
            return (
              <div
                key={v.id}
                className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 transition-colors ${
                  active
                    ? 'border-2 border-emerald-brand dark:border-dark-primary bg-light-primary-container/30 dark:bg-dark-primary-container/30'
                    : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/50 dark:bg-dark-surface-container/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    selectVehicle(v.id);
                    setVehicleSheetOpen(false);
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <span className="w-10 h-10 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center shrink-0">
                    <Car className="w-5 h-5 text-light-primary dark:text-dark-primary" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-sm text-light-on-surface dark:text-dark-on-surface truncate">
                        {v.name} · {v.fuelSystemLabel}
                      </span>
                      {active && <Check className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" />}
                    </div>
                    <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {formatKm(v.odometer)} · план {formatKm(v.monthlyKm)} / міс.
                    </div>
                  </div>
                </button>

                {data.vehicles.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Видалити ${v.name}`}
                    onClick={() => deleteVehicle(v.id)}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-light-on-surface-variant hover:text-coral-warn hover:bg-light-error-container/50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}

          {/* Quick edit active car mileage */}
          <div className="pt-3 mt-1 border-t border-light-outline-variant/70 dark:border-dark-outline-variant grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Одометр ({activeVehicle.name})
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={activeVehicle.odometer}
                onChange={(e) => {
                  const val = parseDecimalInput(e.target.value);
                  if (val !== null && val >= 0) {
                    updateVehicle(activeVehicle.id, { odometer: Math.round(val) });
                  }
                }}
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Пробіг / міс. (км)
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={activeVehicle.monthlyKm}
                onChange={(e) => {
                  const val = parseDecimalInput(e.target.value);
                  if (val !== null && val > 0) {
                    updateVehicle(activeVehicle.id, { monthlyKm: Math.round(val) });
                  }
                }}
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => setCreating(true)}
            className="w-full min-h-[44px] mt-1 rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-sm font-semibold text-light-primary dark:text-dark-primary flex items-center justify-center gap-2 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Додати автомобіль</span>
          </button>
        </div>
      ) : (
        <form onSubmit={handleCreate} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Марка та модель
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Наприклад: Volkswagen Golf"
              required
              className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={hasLpg}
              onChange={(e) => setHasLpg(e.target.checked)}
              className="w-5 h-5 rounded border-light-outline-variant text-emerald-brand focus:ring-emerald-brand"
            />
            <span className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
              Встановлено ГБО
            </span>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Одометр (км)
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={odometer}
                onChange={(e) => setOdometer(e.target.value)}
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Пробіг / міс. (км)
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={monthlyKm}
                onChange={(e) => setMonthlyKm(e.target.value)}
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Витрата газу (л/100)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={lpgCons}
                onChange={(e) => setLpgCons(e.target.value)}
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Витрата А-95 (л/100)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={petrolCons}
                onChange={(e) => setPetrolCons(e.target.value)}
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="flex-1 min-h-[44px] rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Назад
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-bold"
            >
              Створити
            </button>
          </div>
        </form>
      )}
    </SheetModal>
  );
}
