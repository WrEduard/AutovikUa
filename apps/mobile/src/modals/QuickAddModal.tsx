import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  FuelType,
  QuickAddMode,
  ServiceCategory,
  fetchFuelUaSnapshot,
  formatNum,
  formatUAH,
  getDiscountedPricePerLiter,
  loadSelectedFuelRegion,
  parseDecimalInput,
  resolvePricesForStation,
  useActiveStation,
  useActiveVehicle,
  useAppStore,
} from '@autovikua/core';
import { ModalSheet } from '../components/ModalSheet';
import { FormField, SegmentedControl } from '../components/SegmentedControl';
import { useAppTheme } from '../theme';

const MODE_OPTIONS: Array<{ key: QuickAddMode; label: string }> = [
  { key: 'refuel', label: 'Заправка' },
  { key: 'service', label: 'Сервіс / ТО' },
];

const FUEL_OPTIONS: Array<{ key: FuelType; label: string }> = [
  { key: 'lpg', label: 'Газ' },
  { key: 'petrol', label: 'А-95' },
  { key: 'diesel', label: 'ДП' },
];

const CAT_OPTIONS: Array<{ key: ServiceCategory; label: string }> = [
  { key: 'lpg', label: 'ГБО' },
  { key: 'engine', label: 'Двигун' },
  { key: 'chassis', label: 'Ходова' },
  { key: 'other', label: 'Інше' },
];

function todayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function QuickAddModal() {
  const p = useAppTheme();
  const open = useAppStore((s) => s.quickAddOpen);
  const mode = useAppStore((s) => s.quickAddMode);
  const editingRefuel = useAppStore((s) => s.editingRefuel);
  const editingService = useAppStore((s) => s.editingService);
  const closeQuickAdd = useAppStore((s) => s.closeQuickAdd);
  const data = useAppStore((s) => s.data);
  const vehicle = useActiveVehicle();
  const station = useActiveStation();
  const addRefuel = useAppStore((s) => s.addRefuel);
  const updateRefuel = useAppStore((s) => s.updateRefuel);
  const addService = useAppStore((s) => s.addService);
  const updateService = useAppStore((s) => s.updateService);
  const showToast = useAppStore((s) => s.showToast);

  const [tab, setTab] = useState<QuickAddMode>(mode);
  const [date, setDate] = useState(todayStr());
  const [odometer, setOdometer] = useState('');
  const [note, setNote] = useState('');

  // Refuel fields
  const [fuelType, setFuelType] = useState<FuelType>('lpg');
  const [stationName, setStationName] = useState('');
  const [liters, setLiters] = useState('30');
  const [pumpPrice, setPumpPrice] = useState('');
  const [instantDiscount, setInstantDiscount] = useState('0');
  const [percentDiscount, setPercentDiscount] = useState('0');
  const [cashbackPercent, setCashbackPercent] = useState('0');
  const [fullTank, setFullTank] = useState(true);
  const [fetchingPrice, setFetchingPrice] = useState(false);

  // Service fields
  const [category, setCategory] = useState<ServiceCategory>('lpg');
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState('');
  const [intervalKm, setIntervalKm] = useState('');
  const [isLpgSpecific, setIsLpgSpecific] = useState(true);

  const getLatestOdometer = () => {
    const refOdos = data.refuels
      .filter((r) => r.vehicleId === vehicle.id)
      .map((r) => r.odometer);
    const srvOdos = data.services
      .filter((s) => s.vehicleId === vehicle.id)
      .map((s) => s.odometer);
    return Math.max(vehicle.odometer, ...refOdos, ...srvOdos);
  };

  useEffect(() => {
    if (!open) return;
    setTab(mode);
    if (editingRefuel) {
      setFuelType(editingRefuel.fuelType);
      setDate(editingRefuel.date);
      setOdometer(String(editingRefuel.odometer));
      setStationName(editingRefuel.stationName);
      setLiters(String(editingRefuel.liters));
      setPumpPrice(String(editingRefuel.pumpPrice));
      setInstantDiscount(String(editingRefuel.instantDiscount));
      setPercentDiscount(String(editingRefuel.percentDiscount));
      setCashbackPercent(String(editingRefuel.cashbackPercent));
      setFullTank(editingRefuel.fullTank);
      setNote(editingRefuel.note ?? '');
      return;
    }
    if (editingService) {
      setCategory(editingService.category);
      setTitle(editingService.title);
      setDate(editingService.date);
      setOdometer(String(editingService.odometer));
      setCost(String(editingService.cost));
      setIntervalKm(editingService.intervalKm ? String(editingService.intervalKm) : '');
      setIsLpgSpecific(editingService.isLpgSpecific);
      setNote(editingService.note ?? '');
      return;
    }

    const defaultFuel: FuelType = vehicle.hasLpg ? 'lpg' : 'petrol';
    const lastRefuel = data.refuels
      .filter((r) => r.vehicleId === vehicle.id && r.fuelType === defaultFuel)
      .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer)[0];

    setDate(todayStr());
    setOdometer(String(getLatestOdometer()));
    setFuelType(defaultFuel);
    setStationName(lastRefuel?.stationName ?? station.name);
    setLiters(lastRefuel ? String(lastRefuel.liters) : '30');
    setPumpPrice(String(lastRefuel?.pumpPrice ?? vehicle.fuels[defaultFuel].pumpPrice));
    setInstantDiscount(String(lastRefuel?.instantDiscount ?? station.instantDiscount[defaultFuel]));
    setPercentDiscount(String(lastRefuel?.percentDiscount ?? station.percentDiscount));
    setCashbackPercent(String(lastRefuel?.cashbackPercent ?? station.cashbackPercent));
    setFullTank(true);
    setCategory(vehicle.hasLpg ? 'lpg' : 'engine');
    setTitle('');
    setCost('');
    setIntervalKm('');
    setIsLpgSpecific(vehicle.hasLpg);
    setNote('');
  }, [open, mode, editingRefuel, editingService, vehicle.id]);

  const handleFetchFuelUa = async () => {
    setFetchingPrice(true);
    try {
      const snap = await fetchFuelUaSnapshot(false);
      const resolved = resolvePricesForStation(
        snap,
        stationName || station,
        loadSelectedFuelRegion()
      );
      const price = resolved.prices[fuelType];
      if (typeof price === 'number' && price > 0) {
        setPumpPrice(String(price));
        showToast(`Підтягнуто з FUEL.UA (${resolved.sourceLabel})`);
      }
    } catch {
      showToast('Не вдалося отримати ціну FUEL.UA', 'error');
    } finally {
      setFetchingPrice(false);
    }
  };

  const previewEffective = getDiscountedPricePerLiter(
    parseDecimalInput(pumpPrice) ?? 0,
    parseDecimalInput(instantDiscount) ?? 0,
    parseDecimalInput(percentDiscount) ?? 0,
    parseDecimalInput(cashbackPercent) ?? 0,
    true
  );
  const previewTotal = previewEffective * (parseDecimalInput(liters) ?? 0);

  const handleSave = () => {
    const odoVal = parseDecimalInput(odometer);
    if (odoVal === null || odoVal < 0) {
      showToast('Вкажіть коректний пробіг', 'error');
      return;
    }

    if (tab === 'refuel') {
      const lVal = parseDecimalInput(liters);
      const pVal = parseDecimalInput(pumpPrice);
      if (lVal === null || lVal <= 0 || pVal === null || pVal <= 0) {
        showToast('Вкажіть об’єм та ціну пального', 'error');
        return;
      }
      const payload = {
        vehicleId: vehicle.id,
        fuelType,
        date: date.trim() || todayStr(),
        odometer: Math.round(odoVal),
        liters: lVal,
        stationName: stationName.trim() || station.name,
        pumpPrice: pVal,
        instantDiscount: parseDecimalInput(instantDiscount) ?? 0,
        percentDiscount: parseDecimalInput(percentDiscount) ?? 0,
        cashbackPercent: parseDecimalInput(cashbackPercent) ?? 0,
        fullTank,
        note: note.trim() || undefined,
      };
      if (editingRefuel) updateRefuel({ ...payload, id: editingRefuel.id });
      else addRefuel(payload);
      closeQuickAdd();
      return;
    }

    const costVal = parseDecimalInput(cost);
    if (!title.trim() || costVal === null || costVal < 0) {
      showToast('Вкажіть назву робіт та вартість', 'error');
      return;
    }
    const intervalVal = parseDecimalInput(intervalKm);
    const payload = {
      vehicleId: vehicle.id,
      category,
      title: title.trim(),
      date: date.trim() || todayStr(),
      odometer: Math.round(odoVal),
      cost: costVal,
      intervalKm: intervalVal && intervalVal > 0 ? Math.round(intervalVal) : undefined,
      isLpgSpecific,
      note: note.trim() || undefined,
    };
    if (editingService) updateService({ ...payload, id: editingService.id });
    else addService(payload);
    closeQuickAdd();
  };

  const isEditing = Boolean(editingRefuel || editingService);

  return (
    <ModalSheet
      visible={open}
      onClose={closeQuickAdd}
      title={
        isEditing
          ? tab === 'refuel'
            ? 'Редагувати заправку'
            : 'Редагувати ТО'
          : 'Швидке додавання'
      }
      subtitle={vehicle.name}
    >
      {!isEditing && <SegmentedControl options={MODE_OPTIONS} value={tab} onChange={setTab} />}

      {tab === 'refuel' ? (
        <>
          <SegmentedControl
            options={FUEL_OPTIONS}
            value={fuelType}
            onChange={(next) => {
              setFuelType(next);
              const last = data.refuels
                .filter((r) => r.vehicleId === vehicle.id && r.fuelType === next)
                .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer)[0];
              setPumpPrice(String(last?.pumpPrice ?? vehicle.fuels[next].pumpPrice));
              setInstantDiscount(String(last?.instantDiscount ?? station.instantDiscount[next]));
            }}
          />

          <View style={styles.grid2}>
            <View style={styles.col}>
              <FormField label="Дата" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
            </View>
            <View style={styles.col}>
              <FormField
                label="Одометр"
                value={odometer}
                onChangeText={setOdometer}
                keyboardType="number-pad"
                suffix="км"
              />
            </View>
          </View>

          <FormField label="АЗС" value={stationName} onChangeText={setStationName} />

          <View style={styles.grid2}>
            <View style={styles.col}>
              <FormField
                label="Об’єм"
                value={liters}
                onChangeText={setLiters}
                keyboardType="decimal-pad"
                suffix="л"
              />
            </View>
            <View style={styles.col}>
              <FormField
                label="Ціна стели"
                value={pumpPrice}
                onChangeText={setPumpPrice}
                keyboardType="decimal-pad"
                suffix="₴/л"
                rightElement={
                  <TouchableOpacity
                    disabled={fetchingPrice}
                    onPress={() => void handleFetchFuelUa()}
                    style={[styles.inlineFuelUa, { backgroundColor: p.primaryContainer }]}
                  >
                    {fetchingPrice ? (
                      <ActivityIndicator size="small" color={p.primary} />
                    ) : (
                      <Text style={[styles.inlineFuelUaText, { color: p.primary }]}>FUEL.UA</Text>
                    )}
                  </TouchableOpacity>
                }
              />
            </View>
          </View>

          <View style={styles.grid3}>
            <View style={styles.col}>
              <FormField
                label="Миттєва"
                value={instantDiscount}
                onChangeText={setInstantDiscount}
                keyboardType="decimal-pad"
                suffix="₴"
              />
            </View>
            <View style={styles.col}>
              <FormField
                label="Знижка"
                value={percentDiscount}
                onChangeText={setPercentDiscount}
                keyboardType="decimal-pad"
                suffix="%"
              />
            </View>
            <View style={styles.col}>
              <FormField
                label="Кешбек"
                value={cashbackPercent}
                onChangeText={setCashbackPercent}
                keyboardType="decimal-pad"
                suffix="%"
              />
            </View>
          </View>

          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: p.onSurface }]}>До повного бака / балона</Text>
            <Switch
              value={fullTank}
              onValueChange={setFullTank}
              trackColor={{ false: p.surfaceHigh, true: p.emeraldBrand }}
              thumbColor="#FFFFFF"
            />
          </View>

          <FormField
            label="Нотатка"
            value={note}
            onChangeText={setNote}
            placeholder="Необов’язково"
            multiline
          />

          <View style={[styles.previewBox, { backgroundColor: p.primaryContainer }]}>
            <Text style={[styles.previewLabel, { color: p.onPrimaryContainer }]}>
              До сплати ({formatNum(previewEffective, 2)} ₴/л):
            </Text>
            <Text style={[styles.previewValue, { color: p.primary }]}>
              {formatUAH(previewTotal, 2)}
            </Text>
          </View>
        </>
      ) : (
        <>
          <SegmentedControl
            options={CAT_OPTIONS}
            value={category}
            onChange={(next) => {
              setCategory(next);
              if (next === 'lpg') setIsLpgSpecific(true);
            }}
          />

          <FormField
            label="Назва робіт"
            value={title}
            onChangeText={setTitle}
            placeholder="Напр., Заміна фільтрів ГБО"
          />

          <View style={styles.grid2}>
            <View style={styles.col}>
              <FormField label="Дата" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
            </View>
            <View style={styles.col}>
              <FormField
                label="Одометр"
                value={odometer}
                onChangeText={setOdometer}
                keyboardType="number-pad"
                suffix="км"
              />
            </View>
          </View>

          <View style={styles.grid2}>
            <View style={styles.col}>
              <FormField
                label="Вартість"
                value={cost}
                onChangeText={setCost}
                keyboardType="decimal-pad"
                suffix="₴"
              />
            </View>
            <View style={styles.col}>
              <FormField
                label="Інтервал ТО"
                value={intervalKm}
                onChangeText={setIntervalKm}
                keyboardType="number-pad"
                placeholder="10000"
                suffix="км"
              />
            </View>
          </View>

          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: p.onSurface }]}>
              Пов’язано з обслуговуванням ГБО
            </Text>
            <Switch
              value={isLpgSpecific}
              onValueChange={setIsLpgSpecific}
              trackColor={{ false: p.surfaceHigh, true: p.amberFuel }}
              thumbColor="#FFFFFF"
            />
          </View>

          <FormField
            label="Нотатка"
            value={note}
            onChangeText={setNote}
            placeholder="Деталі, артикули..."
            multiline
          />
        </>
      )}

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={handleSave}
        style={[styles.saveBtn, { backgroundColor: p.primary }]}
      >
        <Ionicons name="checkmark-circle-outline" size={18} color={p.onPrimary} />
        <Text style={[styles.saveBtnText, { color: p.onPrimary }]}>
          {isEditing ? 'Зберегти зміни' : 'Зберегти'}
        </Text>
      </TouchableOpacity>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  grid2: { flexDirection: 'row', gap: 10 },
  grid3: { flexDirection: 'row', gap: 8 },
  col: { flex: 1 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  toggleLabel: { fontSize: 13, fontWeight: '600' },
  inlineFuelUa: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  inlineFuelUaText: {
    fontSize: 10,
    fontWeight: '800',
  },
  previewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
  },
  previewLabel: { fontSize: 12, fontWeight: '600' },
  previewValue: { fontSize: 17, fontWeight: '800' },
  saveBtn: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  saveBtnText: { fontSize: 15, fontWeight: '700' },
});
