import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveStation, useActiveVehicle, useAppStore } from '@autovikua/core';
import { useAppTheme } from '../theme';

export function AppHeader() {
  const p = useAppTheme();
  const insets = useSafeAreaInsets();
  const vehicle = useActiveVehicle();
  const station = useActiveStation();
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const setVehicleSheetOpen = useAppStore((s) => s.setVehicleSheetOpen);
  const setStationSheetOpen = useAppStore((s) => s.setStationSheetOpen);
  const setSettingsSheetOpen = useAppStore((s) => s.setSettingsSheetOpen);
  const user = useAppStore((s) => s.user);
  const syncing = useAppStore((s) => s.syncing);

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top + 8,
          backgroundColor: p.surfaceLowest,
          borderBottomColor: p.outlineVariant,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.brand}>
          <View style={[styles.logoDot, { backgroundColor: p.emeraldBrand }]}>
            <Ionicons name="flame" size={16} color="#FFFFFF" />
          </View>
          <Text style={[styles.brandText, { color: p.onSurface }]}>
            Autovik<Text style={{ color: p.emeraldBrand }}>UA</Text>
          </Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            onPress={toggleTheme}
            accessibilityLabel="Перемкнути тему"
            style={[styles.iconBtn, { backgroundColor: p.surfaceLow }]}
          >
            <Ionicons
              name={theme === 'dark' ? 'sunny-outline' : 'moon-outline'}
              size={18}
              color={p.onSurface}
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSettingsSheetOpen(true)}
            accessibilityLabel="Налаштування"
            style={[styles.iconBtn, { backgroundColor: p.surfaceLow }]}
          >
            <Ionicons
              name={syncing ? 'sync-outline' : user ? 'cloud-done-outline' : 'person-outline'}
              size={18}
              color={user ? p.primary : p.onSurface}
            />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.contextRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setVehicleSheetOpen(true)}
          style={[
            styles.contextBtn,
            { backgroundColor: p.surfaceLow, borderColor: p.outlineVariant },
          ]}
        >
          <Ionicons name="car-sport-outline" size={15} color={p.primary} />
          <Text numberOfLines={1} style={[styles.contextText, { color: p.onSurface }]}>
            {vehicle.name}
          </Text>
          <Ionicons name="chevron-down" size={14} color={p.onSurfaceVariant} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setStationSheetOpen(true)}
          style={[
            styles.contextBtn,
            { backgroundColor: p.surfaceLow, borderColor: p.outlineVariant },
          ]}
        >
          <View style={[styles.stationDot, { backgroundColor: station.accentColor }]} />
          <Text numberOfLines={1} style={[styles.contextText, { color: p.onSurface }]}>
            {station.name}
          </Text>
          <Ionicons name="chevron-down" size={14} color={p.onSurfaceVariant} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoDot: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextRow: {
    flexDirection: 'row',
    gap: 8,
  },
  contextBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contextText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  stationDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
});
