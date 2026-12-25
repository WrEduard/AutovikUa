import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@autovikua/core';
import { isFirebaseConfigured } from '../bootstrap.mobile';
import { ModalSheet } from '../components/ModalSheet';
import { Card } from '../components/Card';
import { useAppTheme } from '../theme';

export function SettingsModal() {
  const p = useAppTheme();
  const open = useAppStore((s) => s.settingsSheetOpen);
  const setOpen = useAppStore((s) => s.setSettingsSheetOpen);
  const data = useAppStore((s) => s.data);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const user = useAppStore((s) => s.user);
  const cloudInitialized = useAppStore((s) => s.cloudInitialized);
  const syncing = useAppStore((s) => s.syncing);
  const cloudLoading = useAppStore((s) => s.cloudLoading);
  const syncPaused = useAppStore((s) => s.syncPaused);
  const cloudError = useAppStore((s) => s.cloudError);
  const signInWithGoogle = useAppStore((s) => s.signInWithGoogle);
  const signOutGoogle = useAppStore((s) => s.signOutGoogle);
  const syncLocalToCloud = useAppStore((s) => s.syncLocalToCloud);
  const resyncFromScratch = useAppStore((s) => s.resyncFromScratch);
  const toggleSyncPaused = useAppStore((s) => s.toggleSyncPaused);
  const resetData = useAppStore((s) => s.resetData);

  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <ModalSheet
      visible={open}
      onClose={() => {
        setConfirmReset(false);
        setOpen(false);
      }}
      title="Профіль та налаштування"
      subtitle="Спільна база Firestore з веб-версією AutovikUA"
    >
      {/* Cloud Sync Card */}
      <Card style={styles.section}>
        {!user ? (
          <>
            <View style={styles.rowStart}>
              <Ionicons name="cloud-offline-outline" size={20} color={p.onSurfaceVariant} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.boldTitle, { color: p.onSurface }]}>Локальний режим</Text>
                <Text style={[styles.muted, { color: p.onSurfaceVariant }]}>
                  {isFirebaseConfigured
                    ? 'Увійдіть через Google, щоб синхронізувати авто, заправки та ТО.'
                    : 'Щоб увімкнути хмарну синхронізацію, заповніть apps/mobile/.env (EXPO_PUBLIC_FIREBASE_*).'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => void signInWithGoogle()}
              style={[styles.primaryBtn, { backgroundColor: p.primary }]}
            >
              <Ionicons name="log-in-outline" size={18} color={p.onPrimary} />
              <Text style={{ color: p.onPrimary, fontWeight: '700', fontSize: 14 }}>
                Увійти через Google
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.boldTitle, { color: p.onSurface }]}>
                  {user.displayName || 'Користувач Google'}
                </Text>
                <Text style={[styles.muted, { color: p.onSurfaceVariant }]}>{user.email}</Text>
              </View>
              <TouchableOpacity
                onPress={() => void signOutGoogle()}
                style={[styles.outlineBtn, { borderColor: p.outlineVariant }]}
              >
                <Text style={{ color: p.onSurface, fontSize: 12, fontWeight: '700' }}>Вийти</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.statusText, { color: p.onSurfaceVariant }]}>
              {syncPaused
                ? 'Синхронізація на паузі'
                : syncing || cloudLoading
                  ? 'Синхронізація...'
                  : cloudInitialized
                    ? 'Дельта-синхронізація активна'
                    : 'Потрібен перший перенос або завантаження з хмари'}
            </Text>

            {cloudError ? (
              <Text style={[styles.errorText, { color: p.coralWarn }]}>{cloudError}</Text>
            ) : null}

            <View style={styles.grid2}>
              <TouchableOpacity
                onPress={() => void resyncFromScratch()}
                style={[styles.outlineBtnFlex, { borderColor: p.outlineVariant }]}
              >
                <Ionicons name="cloud-download-outline" size={16} color={p.onSurface} />
                <Text style={[styles.btnLabel, { color: p.onSurface }]}>Підтягнути</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void syncLocalToCloud()}
                style={[styles.outlineBtnFlex, { borderColor: p.outlineVariant }]}
              >
                <Ionicons name="cloud-upload-outline" size={16} color={p.onSurface} />
                <Text style={[styles.btnLabel, { color: p.onSurface }]}>У хмару</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={toggleSyncPaused}
              style={[styles.outlineBtnFlex, { borderColor: p.outlineVariant }]}
            >
              <Ionicons
                name={syncPaused ? 'play-outline' : 'pause-outline'}
                size={16}
                color={p.onSurface}
              />
              <Text style={[styles.btnLabel, { color: p.onSurface }]}>
                {syncPaused ? 'Відновити синхронізацію' : 'Призупинити синхронізацію'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </Card>

      {/* Theme Selector */}
      <View style={{ gap: 8 }}>
        <Text style={[styles.sectionLabel, { color: p.onSurfaceVariant }]}>Оформлення</Text>
        <View style={styles.grid2}>
          <TouchableOpacity
            onPress={() => setTheme('light')}
            style={[
              styles.themeBtn,
              {
                backgroundColor: theme === 'light' ? p.primaryContainer : p.surfaceLowest,
                borderColor: theme === 'light' ? p.primary : p.outlineVariant,
              },
            ]}
          >
            <Ionicons
              name="sunny-outline"
              size={18}
              color={theme === 'light' ? p.primary : p.onSurface}
            />
            <Text style={{ color: theme === 'light' ? p.primary : p.onSurface, fontWeight: '700' }}>
              Світла
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTheme('dark')}
            style={[
              styles.themeBtn,
              {
                backgroundColor: theme === 'dark' ? p.primaryContainer : p.surfaceLowest,
                borderColor: theme === 'dark' ? p.primary : p.outlineVariant,
              },
            ]}
          >
            <Ionicons
              name="moon-outline"
              size={18}
              color={theme === 'dark' ? p.primary : p.onSurface}
            />
            <Text style={{ color: theme === 'dark' ? p.primary : p.onSurface, fontWeight: '700' }}>
              Темна
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Summary */}
      <Card style={styles.rowStart}>
        <Ionicons name="checkmark-circle-outline" size={20} color={p.primary} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.boldTitle, { color: p.onSurface }]}>Дані на пристрої</Text>
          <Text style={[styles.muted, { color: p.onSurfaceVariant }]}>
            Авто: {data.vehicles.length} · АЗС: {data.stations.length} · Заправок: {data.refuels.length} · ТО:{' '}
            {data.services.length}
          </Text>
        </View>
      </Card>

      {/* Reset */}
      {!confirmReset ? (
        <TouchableOpacity
          onPress={() => setConfirmReset(true)}
          style={[styles.resetBtn, { borderColor: p.coralWarn }]}
        >
          <Ionicons name="refresh-outline" size={18} color={p.coralWarn} />
          <Text style={{ color: p.coralWarn, fontWeight: '700' }}>Скинути до стартових даних</Text>
        </TouchableOpacity>
      ) : (
        <Card style={[styles.section, { backgroundColor: p.errorContainer }]}>
          <Text style={{ color: p.onErrorContainer, fontSize: 13, fontWeight: '600' }}>
            Замінити поточні записи демо-даними?
          </Text>
          <View style={styles.grid2}>
            <TouchableOpacity
              onPress={() => setConfirmReset(false)}
              style={[styles.outlineBtnFlex, { borderColor: p.outlineVariant, backgroundColor: p.surfaceLowest }]}
            >
              <Text style={{ color: p.onSurface, fontWeight: '700' }}>Ні</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                resetData();
                setConfirmReset(false);
                setOpen(false);
              }}
              style={[styles.primaryBtn, { backgroundColor: p.coralWarn, flex: 1 }]}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Скинути</Text>
            </TouchableOpacity>
          </View>
        </Card>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  rowStart: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  boldTitle: { fontSize: 14, fontWeight: '700' },
  muted: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  statusText: { fontSize: 12, fontWeight: '600' },
  errorText: { fontSize: 12, lineHeight: 16 },
  sectionLabel: { fontSize: 12, fontWeight: '700' },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  outlineBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  outlineBtnFlex: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnLabel: { fontSize: 12, fontWeight: '700' },
  grid2: { flexDirection: 'row', gap: 10 },
  themeBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  resetBtn: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
