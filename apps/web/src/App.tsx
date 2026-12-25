import { useEffect } from 'react';
import { BottomNav } from './components/BottomNav';
import { CalculatorView } from './components/CalculatorView';
import { Header } from './components/Header';
import { PaybackView } from './components/PaybackView';
import { RefuelsView } from './components/RefuelsView';
import { ServiceView } from './components/ServiceView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { QuickAddSheet } from './components/sheets/QuickAddSheet';
import { SettingsSheet } from './components/sheets/SettingsSheet';
import { StationSheet } from './components/sheets/StationSheet';
import { VehicleSheet } from './components/sheets/VehicleSheet';
import { Toast } from './components/Toast';
import { useAppStore } from "@autovikua/core";
import { AppTab } from "@autovikua/core";

const TAB_TITLES: Record<AppTab, string> = {
  calculator: 'Калькулятор — AutovikUA',
  refuels: 'Заправки — AutovikUA',
  service: 'Сервіс — AutovikUA',
  payback: 'Окупність — AutovikUA',
};

function AppShell() {
  const activeTab = useAppStore((s) => s.activeTab);
  const initAuthListener = useAppStore((s) => s.initAuthListener);

  useEffect(() => {
    const unsubscribe = initAuthListener();
    return unsubscribe;
  }, [initAuthListener]);

  useEffect(() => {
    document.title = TAB_TITLES[activeTab];
  }, [activeTab]);

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background transition-colors duration-200">
      <Header />

      <main className="flex-1 w-full">
        {activeTab === 'calculator' && <CalculatorView />}
        {activeTab === 'refuels' && <RefuelsView />}
        {activeTab === 'service' && <ServiceView />}
        {activeTab === 'payback' && <PaybackView />}
      </main>

      <BottomNav />

      <QuickAddSheet />
      <VehicleSheet />
      <StationSheet />
      <SettingsSheet />
      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
