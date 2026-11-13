import { Platform } from 'react-native';

// Cream surfaces, graphite typography and restrained sage accents.

export const colors = {
  bg: '#f7f6f1', bgElevated: '#fffefb', surfaceMuted: '#eeece4',
  text: '#373c36', textSecondary: '#7c8375', textTertiary: '#9bA18f',
  glassFill: '#fffefb', glassFillStrong: '#fffefb', glassBorder: '#e3e5d9', glassHighlight: '#e3e5d9',
  accent: '#345145', accent2: '#7d916b', accentSoft: '#eeece2', sageSoft: '#e8ecdf',
  accentGradient: ['#345145', '#345145'] as const,
  success: '#6d8e59', danger: '#bd6a59', warning: '#ac874d',
  orbViolet: '#eeece4', orbCyan: '#e6eadf', orbPink: '#eee8dc',
  callBg: '#343c36', callText: '#f3f4eb', callMuted: '#acb6a2',
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 28,
};

export const type = {
  editorial: {fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif', fontSize: 36, lineHeight: 41, color: colors.text, letterSpacing: -0.8},
  eyebrow: {fontSize: 10, letterSpacing: 1.4, color: colors.textTertiary, fontWeight: '600' as const},
  largeTitle: { fontSize: 30, fontWeight: '600' as const, letterSpacing: -0.6, color: colors.text },
  title: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3, color: colors.text },
  headline: { fontSize: 17, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 15, fontWeight: '400' as const, color: colors.text },
  callout: { fontSize: 14, fontWeight: '400' as const, color: colors.textSecondary },
  caption: { fontSize: 12, fontWeight: '500' as const, color: colors.textTertiary },
};

// Height reserved at the bottom of tab screens for the floating glass tab bar.
export const TAB_BAR_SPACE = 92;
