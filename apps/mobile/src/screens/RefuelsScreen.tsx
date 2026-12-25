import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  FuelType,
  computeRealFuelStats,
  formatKm,
  formatNum,
  formatUAH,
  getRefuelNetTotal,
  useActiveVehicle,
  useAppStore,
} from '@autovikua/core';
import { Card } from '../components/Card';
import { SegmentedControl } from '../components/SegmentedControl';
import { FUEL_COLORS, useAppTheme } from '../theme';

type FuelFilter = 'all' | FuelType;

const FILTER_OPTIONS: Array<{ key: FuelFilter; label: string }> = [
  { key: 'all', label: 'Всі' },
  { key: 'lpg', label: 'Газ' },
  { key: 'petrol', label: 'А-95' },
  { key: 'diesel', label: 'ДП' },
];

const FUEL_LABELS: Record<FuelType, string> = {
  lpg: 'Газ',
  petrol: 'А-95',
  diesel: 'ДП',
};

export function RefuelsScreen() {
  const p = useAppTheme();
  const data = useAppStore((s) => s.data);
  const vehicle = useActiveVehicle();
  const openQuickAdd = useAppStore((s) => s.openQuickAdd);
  const openEditRefuel = useAppStore((s) => s.openEditRefuel);
  const deleteRefuel = useAppStore((s) => s.deleteRefuel);

  const [filter, setFilter] = useState<FuelFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const statsByFuel = useMemo(
    () => ({
      lpg: computeRealFuelStats(data.refuels, vehicle.id, 'lpg'),
      petrol: computeRealFuelStats(data.refuels, vehicle.id, 'petrol'),
      diesel: computeRealFuelStats(data.refuels, vehicle.id, 'diesel'),
    }),
    [data.refuels, vehicle.id]
  );

  const focusFuel: FuelType = filter === 'all' ? (vehicle.hasLpg ? 'lpg' : 'petrol') : filter;
  const focusStats = statsByFuel[focusFuel];
  const focusLimit = vehicle.fuels[focusFuel].monthlyLimitLiters;
  const limitPct = focusLimit > 0 ? Math.min(100, Math.round((focusStats.currentMonthLiters / focusLimit) * 100)) : 0;

  const filteredRefuels = useMemo(
    () =>
      data.refuels
        .filter((r) => r.vehicleId === vehicle.id)
        .filter((r) => (filter === 'all' ? true : r.fuelType === filter))
        .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer),
    [data.refuels, vehicle.id, filter]
  );

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: p.onSurface }]}>Журнал заправок</Text>
          <Text style={[styles.subtitle, { color: p.onSurfaceVariant }]}>
            Реальна витрата рахується між повними баками
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => openQuickAdd('refuel')}
          style={[styles.addBtn, { backgroundColor: p.primary }]}
        >
          <Ionicons name="add" size={16} color={p.onPrimary} />
          <Text style={[styles.addBtnText, { color: p.onPrimary }]}>Додати</Text>
        </TouchableOpacity>
      </View>

      <SegmentedControl options={FILTER_OPTIONS} value={filter} onChange={setFilter} scrollable />

      {/* KPI Grid */}
      <View style={styles.kpiGrid}>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>
            Факт ({FUEL_LABELS[focusFuel]})
          </Text>
          <Text style={[styles.kpiValue, { color: FUEL_COLORS[focusFuel] }]}>
            {focusStats.computedConsumption !== null
              ? `${formatNum(focusStats.computedConsumption, 2)} л`
              : '—'}
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            {focusStats.pairCount > 0
              ? `на 100 км · ${focusStats.pairCount} відрізк.`
              : 'потрібно 2+ повні баки'}
          </Text>
        </Card>

        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>Середня ціна</Text>
          <Text style={[styles.kpiValue, { color: p.onSurface }]}>
            {focusStats.avgEffectivePrice !== null
              ? `${formatNum(focusStats.avgEffectivePrice, 2)} ₴`
              : '—'}
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            за літр зі знижками
          </Text>
        </Card>

        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>Витрачено</Text>
          <Text style={[styles.kpiValue, { color: p.onSurface }]}>
            {formatUAH(focusStats.totalNetSpent, 0)}
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            {formatNum(focusStats.totalLiters, 1)} л всього
          </Text>
        </Card>

        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>Ліміт місяця</Text>
          <Text style={[styles.kpiValue, { color: limitPct >= 100 ? p.coralWarn : p.onSurface }]}>
            {formatNum(focusStats.currentMonthLiters, 0)} / {focusLimit} л
          </Text>
          <View style={[styles.progressTrack, { backgroundColor: p.surfaceLow }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${limitPct}%`,
                  backgroundColor: limitPct >= 100 ? p.coralWarn : FUEL_COLORS[focusFuel],
                },
              ]}
            />
          </View>
        </Card>
      </View>

      {/* Refuels list */}
      {filteredRefuels.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="water-outline" size={32} color={p.onSurfaceVariant} />
          <Text style={[styles.emptyText, { color: p.onSurface }]}>
            Заправок у цій категорії поки немає
          </Text>
          <TouchableOpacity
            onPress={() => openQuickAdd('refuel')}
            style={[styles.emptyBtn, { backgroundColor: p.primary }]}
          >
            <Text style={{ color: p.onPrimary, fontWeight: '700' }}>Додати першу заправку</Text>
          </TouchableOpacity>
        </Card>
      ) : (
        <View style={styles.list}>
          {filteredRefuels.map((entry) => {
            const totals = getRefuelNetTotal(entry);
            const segConsumption = statsByFuel[entry.fuelType].consumptionById[entry.id];
            const accent = FUEL_COLORS[entry.fuelType];

            return (
              <Card key={entry.id} style={styles.itemCard}>
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => openEditRefuel(entry)}
                  style={styles.itemMain}
                >
                  <View style={[styles.iconBox, { backgroundColor: `${accent}22` }]}>
                    <Ionicons
                      name={entry.fuelType === 'lpg' ? 'flame' : 'water'}
                      size={18}
                      color={accent}
                    />
                  </View>

                  <View style={styles.itemInfo}>
                    <View style={styles.itemTopLine}>
                      <Text numberOfLines={1} style={[styles.itemTitle, { color: p.onSurface }]}>
                        {entry.stationName} · {formatNum(entry.liters, 1)} л
                      </Text>
                      {segConsumption !== undefined && (
                        <Text style={[styles.segBadge, { color: accent }]}>
                          {formatNum(segConsumption, 1)} л/100
                        </Text>
                      )}
                    </View>
                    <Text style={[styles.itemMeta, { color: p.onSurfaceVariant }]}>
                      {FUEL_LABELS[entry.fuelType]} · {entry.date} · {formatKm(entry.odometer)}
                      {entry.fullTank ? ' · Повний' : ''}
                    </Text>
                    <Text style={[styles.itemMeta, { color: p.onSurfaceVariant }]}>
                      {formatNum(totals.effectivePricePerLiter, 2)} ₴/л
                      {totals.totalSavings > 0 ? ` (економія ${formatUAH(totals.totalSavings, 0)})` : ''}
                    </Text>
                    {entry.note ? (
                      <Text numberOfLines={1} style={[styles.itemNote, { color: p.outline }]}>
                        {entry.note}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>

                <View style={styles.itemRight}>
                  <Text style={[styles.itemCost, { color: p.onSurface }]}>
                    {formatUAH(totals.netTotal, 0)}
                  </Text>
                  {confirmDeleteId === entry.id ? (
                    <TouchableOpacity
                      onPress={() => {
                        deleteRefuel(entry.id);
                        setConfirmDeleteId(null);
                      }}
                      style={[styles.confirmBtn, { backgroundColor: p.coralWarn }]}
                    >
                      <Text style={styles.confirmBtnText}>Так</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={() => setConfirmDeleteId(entry.id)}
                      accessibilityLabel="Видалити заправку"
                      style={styles.trashBtn}
                    >
                      <Ionicons name="trash-outline" size={17} color={p.onSurfaceVariant} />
                    </TouchableOpacity>
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 14,
    paddingBottom: 28,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 11,
  },
  addBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.4%',
    gap: 3,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  kpiSub: {
    fontSize: 11,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  emptyCard: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 28,
  },
  emptyText: {
    fontSize: 14,
    fontWeight: '600',
  },
  emptyBtn: {
    paddingHorizontal: 16,
    minHeight: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: 8,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemInfo: {
    flex: 1,
    gap: 1,
  },
  itemTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  segBadge: {
    fontSize: 11,
    fontWeight: '700',
  },
  itemMeta: {
    fontSize: 11,
  },
  itemNote: {
    fontSize: 11,
    marginTop: 1,
  },
  itemRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  itemCost: {
    fontSize: 15,
    fontWeight: '800',
  },
  trashBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtn: {
    paddingHorizontal: 9,
    minHeight: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});
