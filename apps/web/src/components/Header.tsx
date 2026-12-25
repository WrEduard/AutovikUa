import { Car, ChevronDown, Fuel, Plus, User } from 'lucide-react';
import { useActiveStation, useActiveVehicle, useAppStore } from "@autovikua/core";
import { AppTab } from "@autovikua/core";

const NAV_ITEMS: Array<{ key: AppTab; label: string }> = [
  { key: 'calculator', label: 'Калькулятор' },
  { key: 'refuels', label: 'Заправки' },
  { key: 'service', label: 'Сервіс' },
  { key: 'payback', label: 'Окупність' },
];

export function Header() {
  const activeVehicle = useActiveVehicle();
  const activeStation = useActiveStation();
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setVehicleSheetOpen = useAppStore((s) => s.setVehicleSheetOpen);
  const setStationSheetOpen = useAppStore((s) => s.setStationSheetOpen);
  const setSettingsSheetOpen = useAppStore((s) => s.setSettingsSheetOpen);
  const openQuickAdd = useAppStore((s) => s.openQuickAdd);
  const user = useAppStore((s) => s.user);

  const lpgDiscount = activeVehicle.fuels.lpg.useInstantDiscount
    ? activeVehicle.fuels.lpg.instantDiscount
    : 0;
  const stationBadgeLabel =
    lpgDiscount > 0
      ? `${activeStation.name} -${Number.isInteger(lpgDiscount) ? lpgDiscount : lpgDiscount.toFixed(1)} грн/л`
      : activeStation.name;

  return (
    <header className="sticky top-0 z-30 bg-light-background/95 dark:bg-dark-background/95 backdrop-blur-md border-b border-light-outline-variant dark:border-dark-outline-variant">
      {/* Mobile / Tablet utility top bar faithfully reproducing Stitch artifact */}
      <div className="lg:hidden flex items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setVehicleSheetOpen(true)}
            className="inline-flex items-center gap-1.5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full px-3 min-h-[38px] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors whitespace-nowrap shrink min-w-0"
          >
            <Car className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold truncate">
              {activeVehicle.name} · {activeVehicle.fuelSystemLabel}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setStationSheetOpen(true)}
            className="inline-flex items-center gap-1 bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container rounded-full px-2.5 min-h-[38px] text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
          >
            <Fuel className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{stationBadgeLabel}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSettingsSheetOpen(true)}
          aria-label="Профіль та налаштування"
          className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors shrink-0 overflow-hidden"
        >
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Профіль'}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <User className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Desktop clean 3-zone Top Bar Contract */}
      <div className="hidden lg:flex items-center justify-between gap-8 max-w-6xl mx-auto px-6 h-16">
        <button
          type="button"
          onClick={() => setActiveTab('calculator')}
          className="font-display text-xl font-extrabold tracking-tight text-light-on-background dark:text-dark-on-background whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity"
        >
          AutovikUA
        </button>

        <nav aria-label="Головна навігація" className="flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`relative py-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[19px] h-0.5 bg-light-primary dark:bg-dark-primary rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => openQuickAdd(activeTab === 'service' ? 'service' : 'refuel')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold whitespace-nowrap shrink-0 hover:opacity-95 active:scale-[0.98] transition-all"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Додати запис</span>
        </button>
      </div>
    </header>
  );
}
