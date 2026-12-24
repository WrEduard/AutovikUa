import { Car, ChevronDown, Fuel, Moon, Settings2, Sun } from 'lucide-react';
import { useActiveStation, useActiveVehicle, useAppStore } from '../store/useAppStore';
import { formatKm } from '../utils/calculations';

export function ContextToolbar() {
  const activeVehicle = useActiveVehicle();
  const activeStation = useActiveStation();
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const setVehicleSheetOpen = useAppStore((s) => s.setVehicleSheetOpen);
  const setStationSheetOpen = useAppStore((s) => s.setStationSheetOpen);
  const setSettingsSheetOpen = useAppStore((s) => s.setSettingsSheetOpen);

  const lpgDiscount = activeVehicle.fuels.lpg.useInstantDiscount
    ? activeVehicle.fuels.lpg.instantDiscount
    : 0;
  const stationBadgeLabel =
    lpgDiscount > 0
      ? `${activeStation.name} -${Number.isInteger(lpgDiscount) ? lpgDiscount : lpgDiscount.toFixed(1)} грн/л`
      : activeStation.name;

  return (
    <div className="hidden lg:flex items-center justify-between gap-4 pb-5 mb-6 border-b border-light-outline-variant dark:border-dark-outline-variant">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setVehicleSheetOpen(true)}
          className="inline-flex items-center gap-2 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full px-4 py-2 text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/50 dark:hover:border-dark-primary/50 transition-colors whitespace-nowrap shrink-0"
        >
          <Car className="w-4 h-4 text-light-primary dark:text-dark-primary" aria-hidden="true" />
          <span>{activeVehicle.name}</span>
          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant font-normal">
            · {activeVehicle.fuelSystemLabel}
          </span>
          <ChevronDown className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setStationSheetOpen(true)}
          className="inline-flex items-center gap-1.5 bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container rounded-full px-3.5 py-2 text-sm font-semibold tabular-nums hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
        >
          <Fuel className="w-4 h-4" aria-hidden="true" />
          <span>{stationBadgeLabel}</span>
        </button>

        <span className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums ml-1 whitespace-nowrap">
          Одометр: {formatKm(activeVehicle.odometer)}
          <span aria-hidden="true" className="mx-2 opacity-50">·</span>
          План: {formatKm(activeVehicle.monthlyKm)} / міс.
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'}
          className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setSettingsSheetOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 h-10 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors whitespace-nowrap"
        >
          <Settings2 className="w-4 h-4" aria-hidden="true" />
          <span>Налаштування</span>
        </button>
      </div>
    </div>
  );
}
