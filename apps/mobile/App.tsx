import './src/bootstrap.mobile';
import React, { useMemo } from 'react';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  computeFuelComparison,
  formatUAH,
  useActiveVehicle,
  useAppStore,
} from '@autovikua/core';

export default function App() {
  const data = useAppStore((s) => s.data);
  const activeVehicle = useActiveVehicle();

  const comparison = useMemo(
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
    [activeVehicle, data]
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="auto" />
      <View style={styles.card}>
        <Text style={styles.title}>AutovikUA Mobile</Text>
        <Text style={styles.subtitle}>{activeVehicle.name}</Text>
        {comparison.leader && (
          <Text style={styles.value}>
            Найвигідніше: {comparison.leader.label} — {formatUAH(comparison.leader.horizonCost)} / 100 км
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#F8FAFC',
  },
  card: {
    borderRadius: 16,
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 15,
    color: '#475569',
  },
  value: {
    fontSize: 16,
    fontWeight: '600',
    color: '#059669',
    marginTop: 4,
  },
});
