import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { useAppTheme } from '../theme';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  accentColor?: string;
  padded?: boolean;
}

export function Card({ children, style, accentColor, padded = true }: CardProps) {
  const p = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: p.surfaceLowest,
          borderColor: accentColor ?? p.outlineVariant,
          borderWidth: accentColor ? 1.5 : 1,
          padding: padded ? 14 : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
  },
});
