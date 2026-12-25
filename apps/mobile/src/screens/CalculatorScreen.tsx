import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import {
  CalcMode,
  CostBase,
  FuelType,
  HorizonKey,
  computeFuelComparison,
  fetchFuelUaSnapshot,
  formatFuelUaDate,
  formatKm,
  formatNum,
  formatUAH,
  getHorizonLabel,
  loadFuelUaCache,
  loadSelectedFuelRegion,
  parseDecimalInput,
  resolvePricesForStation,
  saveSelectedFuelRegion,
  useActiveStation,
  useActiveVehicle,
  useAppStore,
} from '@autovikua/core';
import { Card } from '../components/Card';
import { FormField, SegmentedControl } from '../components/SegmentedControl';
import { FUEL_COLORS, useAppTheme } from '../theme';
import { ModalSheet } from '../components/ModalSheet';

const MODE_OPTIONS: Array<{ key: CalcMode; label: string }> = [
  { key: 'theory', label: 'Теорія' },
  { key: 'reality', label: 'Факт' },
  { key: 'compare', label: 'Порівняння' },
];

const HORIZON_OPTIONS: Array<{ key: HorizonKey; label: string }> = [
  { key: '100', label: '100 км' },
  { key: 'month', label: 'Місяць' },
  { key: 'year', label: 'Рік' },
  { key: 'custom', label: 'Свій' },
];

const COST_BASE_OPTIONS: Array<{ key: CostBase; label: string }> = [
  { key: 'fuel', label: 'Тільки пальне' },
  { key: 'fuel_service', label: 'Пальне + ТО' },
];

export function CalculatorScreen() {
  const p = useAppTheme();
  const data = useAppStore((s) => s.data);
  const vehicle = useActiveVehicle();
  const station = useActiveStation();
  const setCalcMode = useAppStore((s) => s.setCalcMode);
  const setHorizon = useAppStore((s) => s.setHorizon);
  const setCustomKm = useAppStore((s) => s.setCustomKm);
  const setCostBase = useAppStore((s) => s.setCostBase);
  const setSensitivityPct = useAppStore((s) => s.setSensitivityPct);
  const toggleIncludeWarmup = useAppStore((s) => s.toggleIncludeWarmup);
  const updateFuelConfig = useAppStore((s) => s.updateFuelConfig);
  const applyPumpPrices = useAppStore((s) => s.applyPumpPrices);
  const showToast = useAppStore((s) => s.showToast);

  const [expandedFuel, setExpandedFuel] = useState<FuelType | null>('lpg');
  const [fuelUaLoading, setFuelUaLoading] = useState(false);
  const [fuelUaSnapshot, setFuelUaSnapshot] = useState(() => loadFuelUaCache());
  const [regionSlug, setRegionSlug] = useState(() => loadSelectedFuelRegion());
  const [regionModalOpen, setRegionModalOpen] = useState(false);
  const [customKmText, setCustomKmText] = useState(String(data.customKm));

  const comparison = useMemo(
    () =>
      computeFuelComparison({
        vehicle,
        refuels: data.refuels,
        services: data.services,
        calcMode: data.calcMode,
        horizon: data.horizon,
        customKm: data.customKm,
        costBase: data.costBase,
        sensitivityPct: data.sensitivityPct,
        includeWarmupInLpg: data.includeWarmupInLpg,
      }),
    [vehicle, data]
  );

  const horizonLabel = getHorizonLabel(data.horizon, comparison.horizonKm);

  const regionEntries = useMemo(() => {
    if (!fuelUaSnapshot) return [];
    return Object.values(fuelUaSnapshot.regions).sort((a, b) =>
      a.name.localeCompare(b.name, 'uk')
    );
  }, [fuelUaSnapshot]);

  const activeRegionName =
    regionSlug && fuelUaSnapshot?.regions[regionSlug]
      ? fuelUaSnapshot.regions[regionSlug].name
      : 'Вся Україна';

  const handleRefreshPrices = async (force = false) => {
    setFuelUaLoading(true);
    try {
      const snap = await fetchFuelUaSnapshot(force);
      setFuelUaSnapshot(snap);
      const resolved = resolvePricesForStation(snap, station, regionSlug);
      applyPumpPrices(resolved.prices, resolved.sourceLabel);
    } catch {
      showToast('Не вдалося отримати ціни FUEL.UA', 'error');
    } finally {
      setFuelUaLoading(false);
    }
  };

  const handleSelectRegion = (slug: string) => {
    setRegionSlug(slug);
    saveSelectedFuelRegion(slug);
    setRegionModalOpen(false);
    if (fuelUaSnapshot) {
      const resolved = resolvePricesForStation(fuelUaSnapshot, station, slug);
      applyPumpPrices(resolved.prices, resolved.sourceLabel);
    }
  };

  const sensitivityColor =
    data.sensitivityPct > 0
      ? p.coralWarn
      : data.sensitivityPct < 0
        ? p.emeraldBrand
        : p.onSurface;

  const breakEvenLabel = (() => {
    if (comparison.breakEvenLpgIncreasePct === null || comparison.breakEvenLpgPumpPrice === null) {
      return null;
    }
    const pct = comparison.breakEvenLpgIncreasePct;
    const sign = pct > 0 ? '+' : '';
    const pctText = Math.abs(pct) < 1 && pct !== 0 ? pct.toFixed(1) : String(pct);
    return `${sign}${pctText}% (${formatNum(comparison.breakEvenLpgPumpPrice, 2)} ₴/л)`;
  })();

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* FUEL.UA Live Pump Price Bar */}
      <Card style={styles.fuelUaBar}>
        <View style={styles.fuelUaLeft}>
          <Text style={[styles.fuelUaTitle, { color: p.onSurface }]}>
            Актуальні ціни стели
          </Text>
          <View style={styles.fuelUaMetaRow}>
            <TouchableOpacity onPress={() => setRegionModalOpen(true)}>
              <Text style={[styles.fuelUaLink, { color: p.secondary }]}>
                {activeRegionName}
              </Text>
            </TouchableOpacity>
            {fuelUaSnapshot?.asof ? (
              <Text style={[styles.fuelUaMeta, { color: p.onSurfaceVariant }]}>
                · {formatFuelUaDate(fuelUaSnapshot.asof)}
              </Text>
            ) : null}
            <TouchableOpacity onPress={() => void Linking.openURL('https://fuel.ua')}>
              <Text style={[styles.fuelUaMeta, { color: p.onSurfaceVariant, textDecorationLine: 'underline' }]}>
                · Дані: FUEL.UA
              </Text>
            </TouchableOpacity>
          </View>
        </View>
        <TouchableOpacity
          disabled={fuelUaLoading}
          onPress={() => void handleRefreshPrices(true)}
          style={[styles.refreshBtn, { backgroundColor: p.primaryContainer }]}
        >
          {fuelUaLoading ? (
            <ActivityIndicator size="small" color={p.primary} />
          ) : (
            <>
              <Ionicons name="refresh" size={14} color={p.primary} />
              <Text style={[styles.refreshText, { color: p.primary }]}>Оновити ціни</Text>
            </>
          )}
        </TouchableOpacity>
      </Card>

      {/* Hero Leader Card */}
      {comparison.leader && (
        <Card accentColor={FUEL_COLORS[comparison.leader.type]} style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroBadgeRow}>
              <View
                style={[
                  styles.leaderBadge,
                  { backgroundColor: p.primaryContainer },
                ]}
              >
                <Ionicons name="trophy-outline" size={13} color={p.primary} />
                <Text style={[styles.leaderBadgeText, { color: p.primary }]}>
                  Найвигідніше
                </Text>
              </View>
              <Text style={[styles.horizonBadge, { color: p.onSurfaceVariant }]}>
                на {horizonLabel}
              </Text>
            </View>
            <Text style={[styles.costPerKm, { color: p.onSurfaceVariant }]}>
              {formatNum(comparison.leader.costPerKm, 2)} ₴/км
            </Text>
          </View>

          <View style={styles.heroMainRow}>
            <View style={styles.heroNameCol}>
              <Text style={[styles.heroFuelName, { color: p.onSurface }]}>
                {comparison.leader.label}
              </Text>
              <Text style={[styles.heroSub, { color: p.onSurfaceVariant }]}>
                {formatNum(comparison.leader.activeConsumption, 1)} л/100 км ·{' '}
                {formatNum(
                  data.horizon === 'month' || data.horizon === 'year'
                    ? comparison.leader.weightedPrice
                    : comparison.leader.effectivePrice,
                  2
                )}{' '}
                ₴/л
              </Text>
            </View>
            <Text
              style={[
                styles.heroPrice,
                { color: FUEL_COLORS[comparison.leader.type] },
              ]}
            >
              {formatUAH(comparison.leader.horizonCost, 0)}
            </Text>
          </View>

          {comparison.runnerUp && (
            <View style={[styles.heroFooter, { borderTopColor: p.outlineVariant }]}>
              <View style={styles.heroFooterCol}>
                <Text style={[styles.footerLabel, { color: p.onSurfaceVariant }]}>
                  Економія vs {comparison.runnerUp.label}
                </Text>
                <Text style={[styles.footerValue, { color: p.primary }]}>
                  +{formatUAH(comparison.savingsPerHorizon, 0)} ({formatNum(comparison.savingsPerKm, 2)} ₴/км)
                </Text>
              </View>
              {breakEvenLabel && (
                <View style={[styles.heroFooterCol, { alignItems: 'flex-end' }]}>
                  <Text style={[styles.footerLabel, { color: p.onSurfaceVariant }]}>
                    Межа вигоди газу
                  </Text>
                  <Text style={[styles.footerValue, { color: p.onSurface }]}>
                    {breakEvenLabel}
                  </Text>
                </View>
              )}
            </View>
          )}
        </Card>
      )}

      {/* Calculation controls */}
      <Card style={styles.controlsCard}>
        <SegmentedControl options={MODE_OPTIONS} value={data.calcMode} onChange={setCalcMode} />
        <SegmentedControl options={HORIZON_OPTIONS} value={data.horizon} onChange={setHorizon} />
        {data.horizon === 'custom' && (
          <FormField
            label="Власна дистанція"
            value={customKmText}
            onChangeText={(txt) => {
              setCustomKmText(txt);
              const parsed = parseDecimalInput(txt);
              if (parsed !== null && parsed >= 1) setCustomKm(Math.round(parsed));
            }}
            keyboardType="number-pad"
            suffix="км"
          />
        )}
        <SegmentedControl
          options={COST_BASE_OPTIONS}
          value={data.costBase}
          onChange={setCostBase}
        />
        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={[styles.toggleTitle, { color: p.onSurface }]}>
              Бензин на прогрів ГБО
            </Text>
            <Text style={[styles.toggleSub, { color: p.onSurfaceVariant }]}>
              +{formatNum(vehicle.lpgWarmupPetrolPer100, 2)} л А-95 / 100 км
            </Text>
          </View>
          <Switch
            value={data.includeWarmupInLpg}
            onValueChange={toggleIncludeWarmup}
            trackColor={{ false: p.surfaceHigh, true: p.emeraldBrand }}
            thumbColor="#FFFFFF"
          />
        </View>
      </Card>

      {/* Sensitivity slider (-60% .. +60%) */}
      <Card style={styles.sliderCard}>
        <View style={styles.sliderHeader}>
          <Text style={[styles.sliderTitle, { color: p.onSurface }]}>
            Зміна ціни газу:{' '}
            <Text style={{ color: sensitivityColor }}>
              {data.sensitivityPct > 0 ? `+${data.sensitivityPct}%` : `${data.sensitivityPct}%`}
            </Text>
          </Text>
          <TouchableOpacity
            onPress={() => setSensitivityPct(0)}
            style={[
              styles.resetPctBtn,
              {
                backgroundColor: data.sensitivityPct === 0 ? p.surfaceLow : p.primaryContainer,
              },
            ]}
          >
            <Text
              style={[
                styles.resetPctText,
                { color: data.sensitivityPct === 0 ? p.onSurfaceVariant : p.primary },
              ]}
            >
              0%
            </Text>
          </TouchableOpacity>
        </View>
        <Slider
          minimumValue={-60}
          maximumValue={60}
          step={1}
          value={data.sensitivityPct}
          onValueChange={setSensitivityPct}
          minimumTrackTintColor={p.emeraldBrand}
          maximumTrackTintColor={p.surfaceHigh}
          thumbTintColor={p.emeraldBrand}
        />
        <View style={styles.sliderTicks}>
          <Text style={[styles.tickText, { color: p.onSurfaceVariant }]}>-60%</Text>
          <Text style={[styles.tickText, { color: p.onSurfaceVariant }]}>0%</Text>
          <Text style={[styles.tickText, { color: p.onSurfaceVariant }]}>+60%</Text>
        </View>
      </Card>

      {/* Fuel Cards */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: p.onSurface }]}>Пальне та тарифи</Text>
        <Text style={[styles.sectionSub, { color: p.onSurfaceVariant }]}>
          {station.name} · {formatKm(comparison.horizonKm)}
        </Text>
      </View>

      {comparison.results.map((res) => {
        const cfg = vehicle.fuels[res.type];
        const expanded = expandedFuel === res.type;
        const accent = FUEL_COLORS[res.type];
        const isLeader = comparison.leader?.type === res.type;

        return (
          <Card
            key={res.type}
            accentColor={isLeader ? accent : undefined}
            style={{ opacity: cfg.enabled ? 1 : 0.65 }}
          >
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setExpandedFuel(expanded ? null : res.type)}
              style={styles.fuelHeader}
            >
              <View style={styles.fuelTitleRow}>
                <View style={[styles.fuelDot, { backgroundColor: accent }]} />
                <View>
                  <Text style={[styles.fuelName, { color: p.onSurface }]}>{cfg.label}</Text>
                  <Text style={[styles.fuelSub, { color: p.onSurfaceVariant }]}>
                    {formatNum(res.effectivePrice, 2)} ₴/л ·{' '}
                    {formatNum(res.activeConsumption, 1)} л/100
                    {res.isUsingRealConsumption ? ' (факт)' : ' (план)'}
                  </Text>
                </View>
              </View>

              <View style={styles.fuelRight}>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.fuelCost, { color: p.onSurface }]}>
                    {formatUAH(res.horizonCost, 0)}
                  </Text>
                  <Text style={[styles.fuelPer100, { color: p.onSurfaceVariant }]}>
                    {formatUAH(res.costPer100Total, 0)} / 100 км
                  </Text>
                </View>
                <Ionicons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={p.onSurfaceVariant}
                />
              </View>
            </TouchableOpacity>

            {res.isLimitExceeded && (
              <View style={[styles.limitWarn, { backgroundColor: p.tertiaryContainer }]}>
                <Ionicons name="warning-outline" size={14} color={p.tertiary} />
                <Text style={[styles.limitWarnText, { color: p.onTertiaryContainer }]}>
                  Перевищено ліміт знижки ({cfg.monthlyLimitLiters} л/міс). Середня:{' '}
                  {formatNum(res.weightedPrice, 2)} ₴/л
                </Text>
              </View>
            )}

            {expanded && (
              <View style={[styles.fuelBody, { borderTopColor: p.outlineVariant }]}>
                <View style={styles.toggleRow}>
                  <Text style={[styles.toggleTitle, { color: p.onSurface }]}>
                    Враховувати у порівнянні
                  </Text>
                  <Switch
                    value={cfg.enabled}
                    onValueChange={(enabled) => updateFuelConfig(res.type, { enabled })}
                    trackColor={{ false: p.surfaceHigh, true: accent }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                <View style={styles.grid2}>
                  <View style={styles.col}>
                    <FormField
                      label="Ціна на стелі"
                      value={String(cfg.pumpPrice)}
                      onChangeText={(txt) => {
                        const v = parseDecimalInput(txt);
                        if (v !== null) updateFuelConfig(res.type, { pumpPrice: v });
                      }}
                      keyboardType="decimal-pad"
                      suffix="₴/л"
                    />
                  </View>
                  <View style={styles.col}>
                    <FormField
                      label="Витрата (план)"
                      value={String(cfg.plannedConsumption)}
                      onChangeText={(txt) => {
                        const v = parseDecimalInput(txt);
                        if (v !== null) updateFuelConfig(res.type, { plannedConsumption: v });
                      }}
                      keyboardType="decimal-pad"
                      suffix="л/100"
                    />
                  </View>
                </View>

                <View style={styles.grid2}>
                  <View style={styles.col}>
                    <FormField
                      label="Знижка миттєва"
                      value={String(cfg.instantDiscount)}
                      onChangeText={(txt) => {
                        const v = parseDecimalInput(txt);
                        if (v !== null) {
                          updateFuelConfig(res.type, {
                            instantDiscount: v,
                            useInstantDiscount: v > 0,
                          });
                        }
                      }}
                      keyboardType="decimal-pad"
                      suffix="₴/л"
                    />
                  </View>
                  <View style={styles.col}>
                    <FormField
                      label="Кешбек"
                      value={String(cfg.cashbackPercent)}
                      onChangeText={(txt) => {
                        const v = parseDecimalInput(txt);
                        if (v !== null) {
                          updateFuelConfig(res.type, {
                            cashbackPercent: v,
                            useCashback: v > 0,
                          });
                        }
                      }}
                      keyboardType="decimal-pad"
                      suffix="%"
                    />
                  </View>
                </View>

                <View style={styles.grid2}>
                  <View style={styles.col}>
                    <FormField
                      label="Знижка %"
                      value={String(cfg.percentDiscount)}
                      onChangeText={(txt) => {
                        const v = parseDecimalInput(txt);
                        if (v !== null) {
                          updateFuelConfig(res.type, {
                            percentDiscount: v,
                            usePercentDiscount: v > 0,
                          });
                        }
                      }}
                      keyboardType="decimal-pad"
                      suffix="%"
                    />
                  </View>
                  <View style={styles.col}>
                    <FormField
                      label="Ліміт АЗС/міс"
                      value={String(cfg.monthlyLimitLiters)}
                      onChangeText={(txt) => {
                        const v = parseDecimalInput(txt);
                        if (v !== null) updateFuelConfig(res.type, { monthlyLimitLiters: v });
                      }}
                      keyboardType="number-pad"
                      suffix="л"
                    />
                  </View>
                </View>

                <View style={[styles.breakdownBox, { backgroundColor: p.surfaceLow }]}>
                  <Text style={[styles.breakdownText, { color: p.onSurfaceVariant }]}>
                    Пальне: {formatUAH(res.costPer100Fuel, 0)} · Прогрів:{' '}
                    {formatUAH(res.costPer100Warmup, 0)} · ТО: {formatUAH(res.costPer100Service, 0)}{' '}
                    на 100 км
                  </Text>
                </View>
              </View>
            )}
          </Card>
        );
      })}

      {/* Region Picker Modal for FUEL.UA */}
      <ModalSheet
        visible={regionModalOpen}
        onClose={() => setRegionModalOpen(false)}
        title="Регіон для цін FUEL.UA"
        subtitle="Використовується, якщо обраної АЗС немає у зрізі"
      >
        <TouchableOpacity
          onPress={() => handleSelectRegion('')}
          style={[
            styles.regionRow,
            {
              backgroundColor: regionSlug === '' ? p.primaryContainer : p.surfaceLowest,
              borderColor: regionSlug === '' ? p.primary : p.outlineVariant,
            },
          ]}
        >
          <Text
            style={[
              styles.regionText,
              { color: regionSlug === '' ? p.primary : p.onSurface },
            ]}
          >
            Вся Україна (середня ціна)
          </Text>
          {regionSlug === '' && <Ionicons name="checkmark" size={18} color={p.primary} />}
        </TouchableOpacity>
        {regionEntries.length === 0 ? (
          <TouchableOpacity
            onPress={() => void handleRefreshPrices(true)}
            style={[styles.loadRegionsBtn, { backgroundColor: p.primary }]}
          >
            <Text style={{ color: p.onPrimary, fontWeight: '700' }}>
              Завантажити список областей
            </Text>
          </TouchableOpacity>
        ) : (
          regionEntries.map((reg) => {
            const active = regionSlug === reg.slug;
            return (
              <TouchableOpacity
                key={reg.slug}
                onPress={() => handleSelectRegion(reg.slug)}
                style={[
                  styles.regionRow,
                  {
                    backgroundColor: active ? p.primaryContainer : p.surfaceLowest,
                    borderColor: active ? p.primary : p.outlineVariant,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.regionText,
                    { color: active ? p.primary : p.onSurface },
                  ]}
                >
                  {reg.name}
                </Text>
                {active && <Ionicons name="checkmark" size={18} color={p.primary} />}
              </TouchableOpacity>
            );
          })
        )}
      </ModalSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 14,
    paddingBottom: 28,
    gap: 12,
  },
  fuelUaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  fuelUaLeft: {
    flex: 1,
    gap: 2,
  },
  fuelUaTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  fuelUaMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  fuelUaLink: {
    fontSize: 12,
    fontWeight: '600',
  },
  fuelUaMeta: {
    fontSize: 11,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    minHeight: 36,
    borderRadius: 10,
  },
  refreshText: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroCard: {
    gap: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  leaderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  leaderBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  horizonBadge: {
    fontSize: 12,
    fontWeight: '600',
  },
  costPerKm: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroNameCol: {
    flex: 1,
    gap: 2,
  },
  heroFuelName: {
    fontSize: 22,
    fontWeight: '800',
  },
  heroSub: {
    fontSize: 12,
  },
  heroPrice: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  heroFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  heroFooterCol: {
    flex: 1,
    gap: 2,
  },
  footerLabel: {
    fontSize: 11,
  },
  footerValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  controlsCard: {
    gap: 10,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleText: {
    flex: 1,
  },
  toggleTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  toggleSub: {
    fontSize: 11,
    marginTop: 1,
  },
  sliderCard: {
    gap: 4,
  },
  sliderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sliderTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  resetPctBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  resetPctText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sliderTicks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -2,
  },
  tickText: {
    fontSize: 11,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 12,
    fontWeight: '600',
  },
  fuelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  fuelTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  fuelDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  fuelName: {
    fontSize: 15,
    fontWeight: '700',
  },
  fuelSub: {
    fontSize: 12,
    marginTop: 1,
  },
  fuelRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fuelCost: {
    fontSize: 16,
    fontWeight: '800',
  },
  fuelPer100: {
    fontSize: 11,
  },
  limitWarn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    padding: 8,
    borderRadius: 10,
  },
  limitWarnText: {
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  fuelBody: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  grid2: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
  },
  breakdownBox: {
    borderRadius: 10,
    padding: 9,
  },
  breakdownText: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  regionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
  },
  regionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  loadRegionsBtn: {
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
