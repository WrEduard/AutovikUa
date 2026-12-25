import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ServiceCategory,
  computeServiceStats,
  formatKm,
  formatNum,
  formatUAH,
  useActiveVehicle,
  useAppStore,
} from '@autovikua/core';
import { Card } from '../components/Card';
import { SegmentedControl } from '../components/SegmentedControl';
import { useAppTheme } from '../theme';

type ServiceFilter = 'all' | ServiceCategory;

const CATEGORY_LABELS: Record<ServiceCategory, string> = {
  lpg: 'ГБО',
  engine: 'Двигун',
  chassis: 'Ходова',
  other: 'Інше',
};

const FILTER_OPTIONS: Array<{ key: ServiceFilter; label: string }> = [
  { key: 'all', label: 'Всі' },
  { key: 'lpg', label: 'ГБО' },
  { key: 'engine', label: 'Двигун' },
  { key: 'chassis', label: 'Ходова' },
  { key: 'other', label: 'Інше' },
];

export function ServiceScreen() {
  const p = useAppTheme();
  const data = useAppStore((s) => s.data);
  const vehicle = useActiveVehicle();
  const openQuickAdd = useAppStore((s) => s.openQuickAdd);
  const openEditService = useAppStore((s) => s.openEditService);
  const deleteService = useAppStore((s) => s.deleteService);

  const [filter, setFilter] = useState<ServiceFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stats = useMemo(
    () => computeServiceStats(data.services, vehicle),
    [data.services, vehicle]
  );

  const allServices = useMemo(
    () =>
      data.services
        .filter((s) => s.vehicleId === vehicle.id)
        .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer),
    [data.services, vehicle.id]
  );

  const filteredServices = useMemo(
    () => allServices.filter((s) => (filter === 'all' ? true : s.category === filter)),
    [allServices, filter]
  );

  const trackers = useMemo(
    () =>
      allServices
        .filter((s) => s.intervalKm && s.intervalKm > 0)
        .map((s) => {
          const interval = s.intervalKm ?? 1;
          const nextOdo = s.odometer + interval;
          const passed = Math.max(0, vehicle.odometer - s.odometer);
          const remaining = nextOdo - vehicle.odometer;
          const pct = Math.min(100, Math.round((passed / interval) * 100));
          return {
            id: s.id,
            title: s.title,
            nextOdo,
            remaining,
            pct,
            intervalKm: interval,
          };
        })
        .sort((a, b) => a.remaining - b.remaining)
        .slice(0, 4),
    [allServices, vehicle.odometer]
  );

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: p.onSurface }]}>Сервіс та ТО</Text>
          <Text style={[styles.subtitle, { color: p.onSurfaceVariant }]}>
            Записи ГБО враховуються у режимі «Пальне + ТО»
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => openQuickAdd('service')}
          style={[styles.addBtn, { backgroundColor: p.primary }]}
        >
          <Ionicons name="add" size={16} color={p.onPrimary} />
          <Text style={[styles.addBtnText, { color: p.onPrimary }]}>Додати</Text>
        </TouchableOpacity>
      </View>

      {/* KPI Strip */}
      <View style={styles.kpiGrid}>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>Всього на сервіс</Text>
          <Text style={[styles.kpiValue, { color: p.onSurface }]}>
            {formatUAH(stats.totalSpent, 0)}
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            {allServices.length} записів
          </Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>Надбавка ТО ГБО</Text>
          <Text style={[styles.kpiValue, { color: p.tertiary }]}>
            {formatNum(stats.lpgSurchargePerKm, 2)} ₴/км
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            +{formatUAH(stats.lpgSurchargePerKm * 100, 0)} / 100 км
          </Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>Обслуг. ГБО</Text>
          <Text style={[styles.kpiValue, { color: p.onSurface }]}>
            {formatUAH(stats.lpgSpent, 0)}
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            фільтри, форсунки
          </Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>Одометр</Text>
          <Text style={[styles.kpiValue, { color: p.primary }]}>
            {formatKm(vehicle.odometer)}
          </Text>
          <Text numberOfLines={1} style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            {vehicle.name}
          </Text>
        </Card>
      </View>

      {/* Upcoming Intervals */}
      {trackers.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: p.onSurface }]}>Інтервали наступного ТО</Text>
          {trackers.map((t) => {
            const overdue = t.remaining <= 0;
            const soon = !overdue && t.remaining <= 2000;
            const barColor = overdue ? p.coralWarn : soon ? p.amberFuel : p.emeraldBrand;
            return (
              <Card key={t.id} style={styles.trackerCard}>
                <View style={styles.trackerTop}>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.trackerTitle, { color: p.onSurface }]}>
                      {t.title}
                    </Text>
                    <Text style={[styles.trackerMeta, { color: p.onSurfaceVariant }]}>
                      Кожні {formatKm(t.intervalKm)} · Наступне: {formatKm(t.nextOdo)}
                    </Text>
                  </View>
                  <Text style={[styles.trackerRemain, { color: barColor }]}>
                    {overdue
                      ? `Простроч. ${formatKm(Math.abs(t.remaining))}`
                      : `Через ${formatKm(t.remaining)}`}
                  </Text>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: p.surfaceLow }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${t.pct}%`, backgroundColor: barColor },
                    ]}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <SegmentedControl options={FILTER_OPTIONS} value={filter} onChange={setFilter} scrollable />

      {filteredServices.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="construct-outline" size={32} color={p.onSurfaceVariant} />
          <Text style={[styles.emptyText, { color: p.onSurface }]}>
            Немає записів сервісу у цій категорії
          </Text>
          <TouchableOpacity
            onPress={() => openQuickAdd('service')}
            style={[styles.emptyBtn, { backgroundColor: p.primary }]}
          >
            <Text style={{ color: p.onPrimary, fontWeight: '700' }}>Додати запис ТО</Text>
          </TouchableOpacity>
        </Card>
      ) : (
        <View style={styles.list}>
          {filteredServices.map((entry) => {
            const isLpg = entry.category === 'lpg';
            const iconName = isLpg
              ? 'flame-outline'
              : entry.category === 'engine'
                ? 'settings-outline'
                : 'construct-outline';
            const iconBg = isLpg ? p.tertiaryContainer : p.secondaryContainer;
            const iconColor = isLpg ? p.onTertiaryContainer : p.onSecondaryContainer;

            return (
              <Card key={entry.id} style={styles.itemCard}>
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => openEditService(entry)}
                  style={styles.itemMain}
                >
                  <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
                    <Ionicons name={iconName} size={18} color={iconColor} />
                  </View>
                  <View style={styles.itemInfo}>
                    <Text numberOfLines={1} style={[styles.itemTitle, { color: p.onSurface }]}>
                      {entry.title}
                    </Text>
                    <Text style={[styles.itemMeta, { color: p.onSurfaceVariant }]}>
                      {CATEGORY_LABELS[entry.category]} · {entry.date} · {formatKm(entry.odometer)}
                    </Text>
                    {entry.isLpgSpecific && (
                      <Text style={[styles.lpgTag, { color: p.tertiary }]}>
                        Впливає на ТО ГБО
                      </Text>
                    )}
                    {entry.note ? (
                      <Text numberOfLines={1} style={[styles.itemNote, { color: p.outline }]}>
                        {entry.note}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>

                <View style={styles.itemRight}>
                  <Text style={[styles.itemCost, { color: p.onSurface }]}>
                    {formatUAH(entry.cost, 0)}
                  </Text>
                  {confirmDeleteId === entry.id ? (
                    <TouchableOpacity
                      onPress={() => {
                        deleteService(entry.id);
                        setConfirmDeleteId(null);
                      }}
                      style={[styles.confirmBtn, { backgroundColor: p.coralWarn }]}
                    >
                      <Text style={styles.confirmBtnText}>Так</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={() => setConfirmDeleteId(entry.id)}
                      accessibilityLabel="Видалити запис ТО"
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
    gap: 2,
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
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  trackerCard: {
    gap: 8,
  },
  trackerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  trackerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  trackerMeta: {
    fontSize: 11,
    marginTop: 1,
  },
  trackerRemain: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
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
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemMeta: {
    fontSize: 11,
  },
  lpgTag: {
    fontSize: 11,
    fontWeight: '700',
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
