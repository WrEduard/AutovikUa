import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppTab, useAppStore } from '@autovikua/core';
import { useAppTheme } from '../theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface TabItem {
  key: AppTab;
  label: string;
  icon: IoniconName;
  activeIcon: IoniconName;
}

const LEFT_TABS: TabItem[] = [
  { key: 'calculator', label: 'Розрахунок', icon: 'calculator-outline', activeIcon: 'calculator' },
  { key: 'refuels', label: 'Заправки', icon: 'water-outline', activeIcon: 'water' },
];

const RIGHT_TABS: TabItem[] = [
  { key: 'service', label: 'Сервіс', icon: 'construct-outline', activeIcon: 'construct' },
  { key: 'payback', label: 'Окупність', icon: 'trending-up-outline', activeIcon: 'trending-up' },
];

export function BottomTabBar() {
  const p = useAppTheme();
  const insets = useSafeAreaInsets();
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openQuickAdd = useAppStore((s) => s.openQuickAdd);

  const renderTab = (tab: TabItem) => {
    const active = activeTab === tab.key;
    return (
      <TouchableOpacity
        key={tab.key}
        activeOpacity={0.8}
        onPress={() => setActiveTab(tab.key)}
        style={styles.tabBtn}
      >
        <Ionicons
          name={active ? tab.activeIcon : tab.icon}
          size={21}
          color={active ? p.primary : p.onSurfaceVariant}
        />
        <Text
          numberOfLines={1}
          style={[
            styles.tabLabel,
            { color: active ? p.primary : p.onSurfaceVariant },
          ]}
        >
          {tab.label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          backgroundColor: p.surfaceLowest,
          borderTopColor: p.outlineVariant,
        },
      ]}
    >
      {LEFT_TABS.map(renderTab)}

      <View style={styles.fabSlot}>
        <TouchableOpacity
          activeOpacity={0.85}
          accessibilityLabel="Швидке додавання"
          onPress={() => openQuickAdd(activeTab === 'service' ? 'service' : 'refuel')}
          style={[styles.fab, { backgroundColor: p.emeraldBrand }]}
        >
          <Ionicons name="add" size={28} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {RIGHT_TABS.map(renderTab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 46,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  fabSlot: {
    width: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 6,
  },
});
