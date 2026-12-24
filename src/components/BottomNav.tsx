import { Calculator, Fuel, Plus, TrendingUp, Wrench } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function BottomNav() {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openQuickAdd = useAppStore((s) => s.openQuickAdd);

  return (
    <nav
      aria-label="Мобільна навігація"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border-t border-light-outline-variant dark:border-dark-outline-variant px-2 pt-1 pb-safe"
    >
      <div className="max-w-lg mx-auto grid grid-cols-[repeat(5,minmax(0,1fr))] items-center h-14">
        <button
          type="button"
          onClick={() => setActiveTab('calculator')}
          aria-current={activeTab === 'calculator' ? 'page' : undefined}
          className={`w-full min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors ${
            activeTab === 'calculator'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          <Calculator className="w-5 h-5 shrink-0" strokeWidth={activeTab === 'calculator' ? 2.4 : 1.9} />
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight truncate max-w-full">Кальк.</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('refuels')}
          aria-current={activeTab === 'refuels' ? 'page' : undefined}
          className={`w-full min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors ${
            activeTab === 'refuels'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          <Fuel className="w-5 h-5 shrink-0" strokeWidth={activeTab === 'refuels' ? 2.4 : 1.9} />
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight truncate max-w-full">Заправки</span>
        </button>

        <div className="w-full h-full flex items-center justify-center">
          <button
            type="button"
            onClick={() => openQuickAdd(activeTab === 'service' ? 'service' : 'refuel')}
            aria-label="Швидко додати запис"
            className="w-11 h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-md hover:opacity-95 active:scale-95 transition-all flex items-center justify-center shrink-0"
          >
            <Plus className="w-6 h-6" strokeWidth={2.5} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('service')}
          aria-current={activeTab === 'service' ? 'page' : undefined}
          className={`w-full min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors ${
            activeTab === 'service'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          <Wrench className="w-5 h-5 shrink-0" strokeWidth={activeTab === 'service' ? 2.4 : 1.9} />
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight truncate max-w-full">Сервіс</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payback')}
          aria-current={activeTab === 'payback' ? 'page' : undefined}
          className={`w-full min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors ${
            activeTab === 'payback'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          <TrendingUp className="w-5 h-5 shrink-0" strokeWidth={activeTab === 'payback' ? 2.4 : 1.9} />
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight truncate max-w-full">Окупність</span>
        </button>
      </div>
    </nav>
  );
}
