import React from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../theme';

interface Option<T extends string> {
  key: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: Array<Option<T>>;
  value: T;
  onChange: (next: T) => void;
  scrollable?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  scrollable = false,
}: SegmentedControlProps<T>) {
  const p = useAppTheme();

  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {options.map((opt) => {
          const active = opt.key === value;
          return (
            <TouchableOpacity
              key={opt.key}
              activeOpacity={0.8}
              onPress={() => onChange(opt.key)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? p.primary : p.surfaceLowest,
                  borderColor: active ? p.primary : p.outlineVariant,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: active ? p.onPrimary : p.onSurface },
                ]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    );
  }

  return (
    <View
      style={[
        styles.track,
        { backgroundColor: p.surfaceLow, borderColor: p.outlineVariant },
      ]}
    >
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <TouchableOpacity
            key={opt.key}
            activeOpacity={0.8}
            onPress={() => onChange(opt.key)}
            style={[
              styles.segment,
              active && { backgroundColor: p.surfaceLowest, borderColor: p.outlineVariant },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.segmentText,
                { color: active ? p.primary : p.onSurfaceVariant },
              ]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

interface FormFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad';
  suffix?: string;
  multiline?: boolean;
  rightElement?: React.ReactNode;
}

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  suffix,
  multiline = false,
  rightElement,
}: FormFieldProps) {
  const p = useAppTheme();

  return (
    <View style={styles.fieldWrap}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: p.onSurfaceVariant }]}>{label}</Text>
        {rightElement}
      </View>
      <View
        style={[
          styles.inputBox,
          multiline && styles.inputBoxMultiline,
          { backgroundColor: p.surfaceLow, borderColor: p.outlineVariant },
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={p.outline}
          keyboardType={keyboardType}
          multiline={multiline}
          style={[
            styles.input,
            multiline && styles.inputMultiline,
            { color: p.onSurface },
          ]}
        />
        {suffix ? (
          <Text style={[styles.suffix, { color: p.onSurfaceVariant }]}>{suffix}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  segment: {
    flex: 1,
    minHeight: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  fieldWrap: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 44,
    gap: 8,
  },
  inputBoxMultiline: {
    minHeight: 68,
    alignItems: 'flex-start',
    paddingVertical: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 6,
  },
  inputMultiline: {
    fontWeight: '400',
    textAlignVertical: 'top',
  },
  suffix: {
    fontSize: 12,
    fontWeight: '600',
  },
});
