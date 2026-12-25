import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppStore } from '@autovikua/core';
import { useAppTheme } from '../theme';

export function ToastBanner() {
  const p = useAppTheme();
  const insets = useSafeAreaInsets();
  const toast = useAppStore((s) => s.toast);

  if (!toast) return null;

  const bg =
    toast.tone === 'error'
      ? p.coralWarn
      : toast.tone === 'info'
        ? p.secondary
        : p.emeraldBrand;

  const icon =
    toast.tone === 'error'
      ? 'alert-circle'
      : toast.tone === 'info'
        ? 'information-circle'
        : 'checkmark-circle';

  return (
    <View
      pointerEvents="none"
      style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + 68 }]}
    >
      <View style={[styles.toast, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={18} color="#FFFFFF" />
        <Text style={styles.text}>{toast.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    maxWidth: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
});
