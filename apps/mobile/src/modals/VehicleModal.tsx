import React, { useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Vehicle,
  formatKm,
  parseDecimalInput,
  useActiveVehicle,
  useAppStore,
} from '@autovikua/core';
import { ModalSheet } from '../components/ModalSheet';
import { Card } from '../components/Card';
import { FormField } from '../components/SegmentedControl';
import { useAppTheme } from '../theme';

export function VehicleModal() {
  const p = useAppTheme();
  const open = useAppStore((s) => s.vehicleSheetOpen);
  const setOpen = useAppStore((s) => s.setVehicleSheetOpen);
  const vehicles = useAppStore((s) => s.data.vehicles);
  const activeVehicle = useActiveVehicle();
  const selectVehicle = useAppStore((s) => s.selectVehicle);
  const addVehicle = useAppStore((s) => s.addVehicle);
  const deleteVehicle = useAppStore((s) => s.deleteVehicle);
  const showToast = useAppStore((s) => s.showToast);

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [odometer, setOdometer] = useState('100000');
  const [monthlyKm, setMonthlyKm] = useState('1000');
  const [hasLpg, setHasLpg] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleAdd = () => {
    if (!name.trim()) {
      showToast('Введіть назву авто', 'error');
      return;
    }
    const odoVal = parseDecimalInput(odometer) ?? 0;
    const mKm = parseDecimalInput(monthlyKm) ?? 1000;
    const newVehicle: Vehicle = {
      ...activeVehicle,
      id: `veh-${Date.now()}`,
      name: name.trim(),
      fuelSystemLabel: hasLpg ? 'ГБО' : 'А-95',
      odometer: Math.round(odoVal),
      monthlyKm: Math.round(mKm),
      hasLpg,
      lpgInstallOdometer: Math.round(odoVal),
    };
    addVehicle(newVehicle);
    setName('');
    setAdding(false);
    setOpen(false);
  };

  return (
    <ModalSheet
      visible={open}
      onClose={() => {
        setAdding(false);
        setConfirmDeleteId(null);
        setOpen(false);
      }}
      title="Автомобілі"
      subtitle="Оберіть або додайте авто до гаража"
    >
      {vehicles.map((v) => {
        const active = v.id === activeVehicle.id;
        return (
          <Card
            key={v.id}
            accentColor={active ? p.emeraldBrand : undefined}
            style={styles.vehRow}
          >
            <TouchableOpacity
              onPress={() => {
                selectVehicle(v.id);
                setOpen(false);
              }}
              style={styles.vehMain}
            >
              <Ionicons
                name={active ? 'checkmark-circle' : 'car-sport-outline'}
                size={22}
                color={active ? p.primary : p.onSurfaceVariant}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.vehName, { color: p.onSurface }]}>{v.name}</Text>
                <Text style={[styles.vehMeta, { color: p.onSurfaceVariant }]}>
                  {v.fuelSystemLabel} · {formatKm(v.odometer)} · {formatKm(v.monthlyKm)}/міс
                </Text>
              </View>
            </TouchableOpacity>

            {vehicles.length > 1 && (
              confirmDeleteId === v.id ? (
                <TouchableOpacity
                  onPress={() => {
                    deleteVehicle(v.id);
                    setConfirmDeleteId(null);
                  }}
                  style={[styles.confirmBtn, { backgroundColor: p.coralWarn }]}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Видалити</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity onPress={() => setConfirmDeleteId(v.id)} style={styles.trashBtn}>
                  <Ionicons name="trash-outline" size={18} color={p.onSurfaceVariant} />
                </TouchableOpacity>
              )
            )}
          </Card>
        );
      })}

      {adding ? (
        <Card style={styles.addCard}>
          <Text style={[styles.sectionTitle, { color: p.onSurface }]}>Нове авто</Text>
          <FormField
            label="Марка та модель"
            value={name}
            onChangeText={setName}
            placeholder="Напр., Hyundai Tucson"
          />
          <View style={styles.grid2}>
            <View style={{ flex: 1 }}>
              <FormField
                label="Одометр"
                value={odometer}
                onChangeText={setOdometer}
                keyboardType="number-pad"
                suffix="км"
              />
            </View>
            <View style={{ flex: 1 }}>
              <FormField
                label="Пробіг/міс"
                value={monthlyKm}
                onChangeText={setMonthlyKm}
                keyboardType="number-pad"
                suffix="км"
              />
            </View>
          </View>
          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: p.onSurface }]}>Встановлено ГБО</Text>
            <Switch
              value={hasLpg}
              onValueChange={setHasLpg}
              trackColor={{ false: p.surfaceHigh, true: p.emeraldBrand }}
              thumbColor="#FFFFFF"
            />
          </View>
          <View style={styles.grid2}>
            <TouchableOpacity
              onPress={() => setAdding(false)}
              style={[styles.secondaryBtn, { borderColor: p.outlineVariant }]}
            >
              <Text style={{ color: p.onSurface, fontWeight: '700' }}>Скасувати</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleAdd}
              style={[styles.primaryBtn, { backgroundColor: p.primary }]}
            >
              <Text style={{ color: p.onPrimary, fontWeight: '700' }}>Додати</Text>
            </TouchableOpacity>
          </View>
        </Card>
      ) : (
        <TouchableOpacity
          onPress={() => setAdding(true)}
          style={[styles.addTrigger, { backgroundColor: p.primary }]}
        >
          <Ionicons name="add" size={18} color={p.onPrimary} />
          <Text style={{ color: p.onPrimary, fontWeight: '700', fontSize: 14 }}>Додати автомобіль</Text>
        </TouchableOpacity>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  vehRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  vehMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  vehName: { fontSize: 15, fontWeight: '700' },
  vehMeta: { fontSize: 12, marginTop: 1 },
  trashBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  confirmBtn: { paddingHorizontal: 10, minHeight: 32, borderRadius: 8, justifyContent: 'center' },
  addCard: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  grid2: { flexDirection: 'row', gap: 10 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toggleLabel: { fontSize: 13, fontWeight: '600' },
  secondaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTrigger: {
    minHeight: 46,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
