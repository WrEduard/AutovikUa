import { useAppStore } from '@autovikua/core';

export interface AppPalette {
  isDark: boolean;
  // Brand accents
  emeraldBrand: string;
  petrolBlue: string;
  amberFuel: string;
  coralWarn: string;
  // Semantic surfaces & text (mirrored from apps/web/src/index.css)
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  error: string;
  errorContainer: string;
  onErrorContainer: string;
  background: string;
  surfaceLowest: string;
  surfaceLow: string;
  surfaceContainer: string;
  surfaceHigh: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  shadow: string;
}

export const LIGHT_PALETTE: AppPalette = {
  isDark: false,
  emeraldBrand: '#16A34A',
  petrolBlue: '#0284C7',
  amberFuel: '#D97706',
  coralWarn: '#DC2626',
  primary: '#006B2C',
  onPrimary: '#FFFFFF',
  primaryContainer: '#DCFCE7',
  onPrimaryContainer: '#052E16',
  secondary: '#0369A1',
  secondaryContainer: '#E0F2FE',
  onSecondaryContainer: '#0C4A6E',
  tertiary: '#9A3412',
  tertiaryContainer: '#FEF3C7',
  onTertiaryContainer: '#78350F',
  error: '#BA1A1A',
  errorContainer: '#FEE2E2',
  onErrorContainer: '#7F1D1D',
  background: '#F8FAFC',
  surfaceLowest: '#FFFFFF',
  surfaceLow: '#F1F5F9',
  surfaceContainer: '#E2E8F0',
  surfaceHigh: '#CBD5E1',
  onSurface: '#0F172A',
  onSurfaceVariant: '#475569',
  outline: '#64748B',
  outlineVariant: '#CBD5E1',
  shadow: 'rgba(15, 23, 42, 0.08)',
};

export const DARK_PALETTE: AppPalette = {
  isDark: true,
  emeraldBrand: '#16A34A',
  petrolBlue: '#0284C7',
  amberFuel: '#D97706',
  coralWarn: '#DC2626',
  primary: '#4ADE80',
  onPrimary: '#052E16',
  primaryContainer: '#14532D',
  onPrimaryContainer: '#DCFCE7',
  secondary: '#38BDF8',
  secondaryContainer: '#0C4A6E',
  onSecondaryContainer: '#E0F2FE',
  tertiary: '#FBBF24',
  tertiaryContainer: '#78350F',
  onTertiaryContainer: '#FEF3C7',
  error: '#FCA5A5',
  errorContainer: '#7F1D1D',
  onErrorContainer: '#FEE2E2',
  background: '#0B131E',
  surfaceLowest: '#0F1926',
  surfaceLow: '#111C2B',
  surfaceContainer: '#172436',
  surfaceHigh: '#1E2E42',
  onSurface: '#F1F5F9',
  onSurfaceVariant: '#94A3B8',
  outline: '#64748B',
  outlineVariant: '#293B52',
  shadow: 'rgba(0, 0, 0, 0.35)',
};

export function useAppTheme(): AppPalette {
  const theme = useAppStore((s) => s.theme);
  return theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

export const FUEL_COLORS = {
  lpg: '#16A34A',
  petrol: '#0284C7',
  diesel: '#D97706',
} as const;
