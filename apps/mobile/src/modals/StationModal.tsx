import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  StationPreset,
  parseDecimalInput,
  useActiveStation,
  useAppStore,
} from '@autovikua/core';
import { ModalSheet } from '../components/ModalSheet';
import { Card } from '../components/Card';
import { FormField } from '../components/SegmentedControl';
import { useAppTheme } from '../theme';

export function StationModal() {
  const p = useAppTheme();
  const open = useAppStore((s) => s.stationSheetOpen);
  const setOpen = useAppStore((s) => s.setStationSheetOpen);
  const stations = useAppStore((s) => s.data.stations);
  const activeStation = useActiveStation();
  const selectStation = useAppStore((s) => s.selectStation);
  const updateStation = useAppStore((s) => s.updateStation);
  const addStation = useAppStore((s) => s.addStation);
  const deleteStation = useAppStore((s) => s.deleteStation);
  const showToast = useAppStore((s) => s.showToast);

  // Draft-only editing so changes apply only when user taps «Оновити»
  const [name, setName] = useState(activeStation.name);
  const [lpgDisc, setLpgDisc] = useState(String(activeStation.instantDiscount.lpg));
  const [petrolDisc, setPetrolDisc] = useState(String(activeStation.instantDiscount.petrol));
  const [dieselDisc, setDieselDisc] = useState(String(activeStation.instantDiscount.diesel));
  const [pctDisc, setPctDisc] = useState(String(activeStation.percentDiscount));
  const [cashback, setCashback] = useState(String(activeStation.cashbackPercent));
  const [limit, setLimit] = useState(String(activeStation.monthlyLimitLiters));
  const [note, setNote] = useState(activeStation.note);
  const [isNew, setIsNew] = useState(false);

  const loadDraft = (st: StationPreset) => {
    setName(st.name);
    setLpgDisc(String(st.instantDiscount.lpg));
    setPetrolDisc(String(st.instantDiscount.petrol));
    setDieselDisc(String(st.instantDiscount.diesel));
    setPctDisc(String(st.percentDiscount));
    setCashback(String(st.cashbackPercent));
    setLimit(String(st.monthlyLimitLiters));
    setNote(st.note);
  };

  useEffect(() => {
    if (open && !isNew) {
      loadDraft(activeStation);
    }
  }, [open, activeStation.id, isNew]);

  const handleSave = () => {
    if (!name.trim()) {
      showToast('Введіть назву АЗС', 'error');
      return;
    }
    const patch = {
      name: name.trim(),
      instantDiscount: {
        lpg: parseDecimalInput(lpgDisc) ?? 0,
        petrol: parseDecimalInput(petrolDisc) ?? 0,
        diesel: parseDecimalInput(dieselDisc) ?? 0,
      },
      percentDiscount: parseDecimalInput(pctDisc) ?? 0,
      cashbackPercent: parseDecimalInput(cashback) ?? 0,
      monthlyLimitLiters: Math.round(parseDecimalInput(limit) ?? 0),
      note: note.trim(),
    };
    if (isNew) {
      addStation(
        {
          id: `st-${Date.now()}`,
          accentColor: '#64748B',
          ...patch,
        },
        true
      );
      setIsNew(false);
    } else {
      updateStation(activeStation.id, patch, true);
    }
    setOpen(false);
  };

  return (
    <ModalSheet
      visible={open}
      onClose={() => {
        setIsNew(false);
        setOpen(false);
      }}
      title="Пресети АЗС"
      subtitle="Редагування застосовується лише після «Оновити»"
    >
      <View style={styles.chipsWrap}>
        {stations.map((st) => {
          const selected = !isNew && st.id === activeStation.id;
          return (
            <TouchableOpacity
              key={st.id}
              onPress={() => {
                setIsNew(false);
                selectStation(st.id, true);
                loadDraft(st);
              }}
              style={[
                styles.stChip,
                {
                  backgroundColor: selected ? p.primaryContainer : p.surfaceLowest,
                  borderColor: selected ? p.primary : p.outlineVariant,
                },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: st.accentColor }]} />
              <Text style={[styles.stChipText, { color: selected ? p.primary : p.onSurface }]}>
                {st.name}
              </Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          onPress={() => {
            setIsNew(true);
            setName('');
            setLpgDisc('0');
            setPetrolDisc('0');
            setDieselDisc('0');
            setPctDisc('0');
            setCashback('0');
            setLimit('200');
            setNote('');
          }}
          style={[
            styles.stChip,
            {
              backgroundColor: isNew ? p.primaryContainer : p.surfaceLow,
              borderColor: isNew ? p.primary : p.outlineVariant,
            },
          ]}
        >
          <Ionicons name="add" size={14} color={isNew ? p.primary : p.onSurface} />
          <Text style={[styles.stChipText, { color: isNew ? p.primary : p.onSurface }]}>Нова</Text>
        </TouchableOpacity>
      </View>

      <Card style={styles.editor}>
        <FormField label="Назва мережі" value={name} onChangeText={setName} />
        <View style={styles.grid3}>
          <View style={styles.col}>
            <FormField
              label="Газ"
              value={lpgDisc}
              onChangeText={setLpgDisc}
              keyboardType="decimal-pad"
              suffix="₴/л"
            />
          </View>
          <View style={styles.col}>
            <FormField
              label="А-95"
              value={petrolDisc}
              onChangeText={setPetrolDisc}
              keyboardType="decimal-pad"
              suffix="₴/л"
            />
          </View>
          <View style={styles.col}>
            <FormField
              label="ДП"
              value={dieselDisc}
              onChangeText={setDieselDisc}
              keyboardType="decimal-pad"
              suffix="₴/л"
            />
          </View>
        </View>
        <View style={styles.grid3}>
          <View style={styles.col}>
            <FormField
              label="Знижка"
              value={pctDisc}
              onChangeText={setPctDisc}
              keyboardType="decimal-pad"
              suffix="%"
            />
          </View>
          <View style={styles.col}>
            <FormField
              label="Кешбек"
              value={cashback}
              onChangeText={setCashback}
              keyboardType="decimal-pad"
              suffix="%"
            />
          </View>
          <View style={styles.col}>
            <FormField
              label="Ліміт"
              value={limit}
              onChangeText={setLimit}
              keyboardType="number-pad"
              suffix="л"
            />
          </View>
        </View>
        <FormField label="Примітка" value={note} onChangeText={setNote} />

        <View style={styles.btnRow}>
          {!isNew && stations.length > 1 && (
            <TouchableOpacity
              onPress={() => {
                deleteStation(activeStation.id);
              }}
              style={[styles.deleteBtn, { borderColor: p.coralWarn }]}
            >
              <Ionicons name="trash-outline" size={18} color={p.coralWarn} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={handleSave}
            style={[styles.saveBtn, { backgroundColor: p.primary }]}
          >
            <Text style={{ color: p.onPrimary, fontSize: 15, fontWeight: '700' }}>
              {isNew ? 'Створити' : 'Оновити'}
            </Text>
          </TouchableOpacity>
        </View>
      </Card>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 999 },
  stChipText: { fontSize: 13, fontWeight: '600' },
  editor: { gap: 10 },
  grid3: { flexDirection: 'row', gap: 8 },
  col: { flex: 1 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  deleteBtn: {
    width: 46,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
