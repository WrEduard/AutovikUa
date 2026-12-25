import { hydrateMobileStorage, isFirebaseConfigured } from './src/bootstrap.mobile';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAppStore } from '@autovikua/core';
import { AppHeader } from './src/components/AppHeader';
import { BottomTabBar } from './src/components/BottomTabBar';
import { ToastBanner } from './src/components/ToastBanner';
import { CalculatorScreen } from './src/screens/CalculatorScreen';
import { RefuelsScreen } from './src/screens/RefuelsScreen';
import { ServiceScreen } from './src/screens/ServiceScreen';
import { PaybackScreen } from './src/screens/PaybackScreen';
import { QuickAddModal } from './src/modals/QuickAddModal';
import { VehicleModal } from './src/modals/VehicleModal';
import { StationModal } from './src/modals/StationModal';
import { SettingsModal } from './src/modals/SettingsModal';
import { useAppTheme } from './src/theme';

function MobileShell() {
  const p = useAppTheme();
  const activeTab = useAppStore((s) => s.activeTab);
  const theme = useAppStore((s) => s.theme);
  const initAuthListener = useAppStore((s) => s.initAuthListener);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    void hydrateMobileStorage().finally(() => {
      if (active) setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !isFirebaseConfigured) return;
    return initAuthListener();
  }, [hydrated, initAuthListener]);

  if (!hydrated) {
    return (
      <View style={[styles.splash, { backgroundColor: p.background }]}>
        <ActivityIndicator size="large" color={p.emeraldBrand} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: p.background }]}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <AppHeader />

      <View style={styles.content}>
        {activeTab === 'calculator' && <CalculatorScreen />}
        {activeTab === 'refuels' && <RefuelsScreen />}
        {activeTab === 'service' && <ServiceScreen />}
        {activeTab === 'payback' && <PaybackScreen />}
      </View>

      <BottomTabBar />

      <QuickAddModal />
      <VehicleModal />
      <StationModal />
      <SettingsModal />
      <ToastBanner />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MobileShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  root: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
