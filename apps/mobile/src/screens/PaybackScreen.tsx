import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import {
  computePaybackData,
  formatKm,
  formatNum,
  formatUAH,
  parseDecimalInput,
  useActiveVehicle,
  useAppStore,
} from '@autovikua/core';
import { Card } from '../components/Card';
import { FormField } from '../components/SegmentedControl';
import { FUEL_COLORS, useAppTheme } from '../theme';

export function PaybackScreen() {
  const p = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const data = useAppStore((s) => s.data);
  const vehicle = useActiveVehicle();
  const updateVehicle = useAppStore((s) => s.updateVehicle);

  const payback = useMemo(
    () => computePaybackData(vehicle, data.refuels, data.services),
    [vehicle, data.refuels, data.services]
  );

  // Native SVG chart dimensions
  const chartW = Math.max(260, windowWidth - 56);
  const chartH = 190;
  const padL = 46;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const maxKm = payback.chartPoints[payback.chartPoints.length - 1]?.km || 50000;
  const maxCost = Math.max(
    1,
    ...payback.chartPoints.map((pt) => Math.max(pt.petrolCost, pt.lpgTotalCost))
  );

  const toX = (km: number) => padL + (km / maxKm) * plotW;
  const toY = (cost: number) => padT + plotH - (cost / maxCost) * plotH;

  const petrolLine = payback.chartPoints
    .map((pt) => `${toX(pt.km).toFixed(1)},${toY(pt.petrolCost).toFixed(1)}`)
    .join(' ');
  const lpgLine = payback.chartPoints
    .map((pt) => `${toX(pt.km).toFixed(1)},${toY(pt.lpgTotalCost).toFixed(1)}`)
    .join(' ');

  const breakEvenInRange =
    payback.breakEvenKm !== null && payback.breakEvenKm <= maxKm ? payback.breakEvenKm : null;
  const breakEvenCost =
    breakEvenInRange !== null ? payback.petrol.costPerKm * breakEvenInRange : 0;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View>
        <Text style={[styles.title, { color: p.onSurface }]}>Окупність ГБО</Text>
        <Text style={[styles.subtitle, { color: p.onSurfaceVariant }]}>
          Враховує реальний розхід, бензин на прогрів та ТО ГБО
        </Text>
      </View>

      {/* Hero Progress Card */}
      <Card accentColor={p.emeraldBrand} style={styles.heroCard}>
        <View style={styles.heroRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.heroLabel, { color: p.onSurfaceVariant }]}>
              {payback.progressPct >= 100
                ? 'Обладнання повністю окупилось!'
                : 'Точка окупності ГБО'}
            </Text>
            <Text style={[styles.heroValue, { color: p.primary }]}>
              {payback.breakEvenKm !== null ? formatKm(payback.breakEvenKm) : 'Не окупається'}
            </Text>
            {payback.breakEvenMonths !== null && (
              <Text style={[styles.heroMeta, { color: p.onSurfaceVariant }]}>
                ≈ {formatNum(payback.breakEvenMonths, 1)} міс. при {formatKm(vehicle.monthlyKm)}/міс
              </Text>
            )}
          </View>
          <View style={[styles.pctBadge, { backgroundColor: p.primaryContainer }]}>
            <Text style={[styles.pctText, { color: p.primary }]}>
              {Math.round(payback.progressPct)}%
            </Text>
          </View>
        </View>

        <View style={[styles.progressTrack, { backgroundColor: p.surfaceLow }]}>
          <View
            style={[
              styles.progressFill,
              { width: `${payback.progressPct}%`, backgroundColor: p.emeraldBrand },
            ]}
          />
        </View>

        <View style={styles.progressLabels}>
          <Text style={[styles.progressMeta, { color: p.onSurfaceVariant }]}>
            Заощаджено: {formatUAH(payback.savedSoFar, 0)}
          </Text>
          <Text style={[styles.progressMeta, { color: p.onSurfaceVariant }]}>
            Залишилось: {formatUAH(payback.remainingToBreakEven, 0)}
          </Text>
        </View>
      </Card>

      {/* KPI Grid */}
      <View style={styles.kpiGrid}>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>Інвестиція</Text>
          <Text style={[styles.kpiValue, { color: p.onSurface }]}>
            {formatUAH(payback.totalInvestment, 0)}
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            монтаж + реєстрація
          </Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>Економія / км</Text>
          <Text
            style={[
              styles.kpiValue,
              { color: payback.netSavingsPerKm > 0 ? p.primary : p.coralWarn },
            ]}
          >
            {formatNum(payback.netSavingsPerKm, 2)} ₴
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            чиста різниця
          </Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>За місяць</Text>
          <Text style={[styles.kpiValue, { color: p.onSurface }]}>
            {formatUAH(payback.savingsPerMonth, 0)}
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            пробіг {formatKm(vehicle.monthlyKm)}
          </Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: p.onSurfaceVariant }]}>За рік</Text>
          <Text style={[styles.kpiValue, { color: p.primary }]}>
            {formatUAH(payback.savingsPerYear, 0)}
          </Text>
          <Text style={[styles.kpiSub, { color: p.onSurfaceVariant }]}>
            на газі проїхано {formatKm(payback.drivenOnLpgKm)}
          </Text>
        </Card>
      </View>

      {/* Native SVG Cumulative Cost Chart */}
      <Card style={styles.chartCard}>
        <Text style={[styles.chartTitle, { color: p.onSurface }]}>
          Кумулятивні витрати: Бензин vs ГБО
        </Text>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: FUEL_COLORS.petrol }]} />
            <Text style={[styles.legendText, { color: p.onSurfaceVariant }]}>Бензин А-95</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: FUEL_COLORS.lpg }]} />
            <Text style={[styles.legendText, { color: p.onSurfaceVariant }]}>ГБО + монтаж</Text>
          </View>
        </View>

        <Svg width={chartW} height={chartH}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH - t * plotH;
            const valK = Math.round((t * maxCost) / 1000);
            return (
              <React.Fragment key={t}>
                <Line
                  x1={padL}
                  y1={y}
                  x2={chartW - padR}
                  y2={y}
                  stroke={p.outlineVariant}
                  strokeWidth={0.7}
                  strokeDasharray="3,3"
                />
                <SvgText
                  x={padL - 6}
                  y={y + 4}
                  fontSize={9}
                  fill={p.onSurfaceVariant}
                  textAnchor="end"
                >
                  {valK}т
                </SvgText>
              </React.Fragment>
            );
          })}

          {[0, 0.5, 1].map((t) => {
            const kmVal = t * maxKm;
            return (
              <SvgText
                key={t}
                x={toX(kmVal)}
                y={chartH - 8}
                fontSize={9}
                fill={p.onSurfaceVariant}
                textAnchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'}
              >
                {kmVal === 0 ? '0' : `${Math.round(kmVal / 1000)} тис.`}
              </SvgText>
            );
          })}

          <Polyline
            points={petrolLine}
            fill="none"
            stroke={FUEL_COLORS.petrol}
            strokeWidth={2.5}
          />
          <Polyline
            points={lpgLine}
            fill="none"
            stroke={FUEL_COLORS.lpg}
            strokeWidth={2.5}
          />

          {breakEvenInRange !== null && (
            <>
              <Circle
                cx={toX(breakEvenInRange)}
                cy={toY(breakEvenCost)}
                r={5}
                fill={p.emeraldBrand}
                stroke={p.surfaceLowest}
                strokeWidth={2}
              />
            </>
          )}
        </Svg>
      </Card>

      {/* Editable Assumptions */}
      <Card style={styles.paramsCard}>
        <Text style={[styles.sectionTitle, { color: p.onSurface }]}>Параметри ГБО</Text>

        <View style={styles.grid2}>
          <View style={styles.col}>
            <FormField
              label="Вартість монтажу"
              value={String(vehicle.lpgInstallCost)}
              onChangeText={(txt) => {
                const v = parseDecimalInput(txt);
                if (v !== null) updateVehicle(vehicle.id, { lpgInstallCost: v });
              }}
              keyboardType="number-pad"
              suffix="₴"
            />
          </View>
          <View style={styles.col}>
            <FormField
              label="Реєстрація (Сервіс. центр)"
              value={String(vehicle.lpgRegistrationCost)}
              onChangeText={(txt) => {
                const v = parseDecimalInput(txt);
                if (v !== null) updateVehicle(vehicle.id, { lpgRegistrationCost: v });
              }}
              keyboardType="number-pad"
              suffix="₴"
            />
          </View>
        </View>

        <View style={styles.grid2}>
          <View style={styles.col}>
            <FormField
              label="Одометр встановлення"
              value={String(vehicle.lpgInstallOdometer)}
              onChangeText={(txt) => {
                const v = parseDecimalInput(txt);
                if (v !== null) updateVehicle(vehicle.id, { lpgInstallOdometer: v });
              }}
              keyboardType="number-pad"
              suffix="км"
            />
          </View>
          <View style={styles.col}>
            <FormField
              label="Пробіг на місяць"
              value={String(vehicle.monthlyKm)}
              onChangeText={(txt) => {
                const v = parseDecimalInput(txt);
                if (v !== null) updateVehicle(vehicle.id, { monthlyKm: v });
              }}
              keyboardType="number-pad"
              suffix="км"
            />
          </View>
        </View>

        <View style={styles.grid2}>
          <View style={styles.col}>
            <FormField
              label="Прогрів (А-95)"
              value={String(vehicle.lpgWarmupPetrolPer100)}
              onChangeText={(txt) => {
                const v = parseDecimalInput(txt);
                if (v !== null) updateVehicle(vehicle.id, { lpgWarmupPetrolPer100: v });
              }}
              keyboardType="decimal-pad"
              suffix="л/100"
            />
          </View>
          <View style={styles.col}>
            <FormField
              label="Надбавка ТО ГБО"
              value={String(vehicle.lpgMaintenanceSurchargePerKm)}
              onChangeText={(txt) => {
                const v = parseDecimalInput(txt);
                if (v !== null) updateVehicle(vehicle.id, { lpgMaintenanceSurchargePerKm: v });
              }}
              keyboardType="decimal-pad"
              suffix="₴/км"
            />
          </View>
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 14,
    paddingBottom: 28,
    gap: 12,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  heroCard: {
    gap: 10,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  heroValue: {
    fontSize: 26,
    fontWeight: '800',
    marginTop: 1,
  },
  heroMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  pctBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  pctText: {
    fontSize: 18,
    fontWeight: '800',
  },
  progressTrack: {
    height: 9,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressMeta: {
    fontSize: 11,
    fontWeight: '600',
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
  chartCard: {
    gap: 8,
  },
  chartTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  legendRow: {
    flexDirection: 'row',
    gap: 14,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
  },
  paramsCard: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  grid2: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
  },
});
