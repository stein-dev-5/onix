// Onix design tokens: dark "onyx" base with liquid-glass surfaces.

export const colors = {
  bg: '#06060A',
  bgElevated: '#0E0E16',

  text: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.64)',
  textTertiary: 'rgba(255,255,255,0.40)',

  glassFill: 'rgba(255,255,255,0.07)',
  glassFillStrong: 'rgba(255,255,255,0.12)',
  glassBorder: 'rgba(255,255,255,0.14)',
  glassHighlight: 'rgba(255,255,255,0.22)',

  accent: '#8B7CFF',
  accent2: '#4FD8F5',
  accentGradient: ['#9A7BFF', '#5B8CFF', '#4FD8F5'] as const,

  success: '#34D399',
  danger: '#FF5A6E',
  warning: '#FFC857',

  orbViolet: '#6D4BFF',
  orbCyan: '#1FB6E0',
  orbPink: '#E0469B',
};

export const radius = {
  sm: 12,
  md: 18,
  lg: 24,
  xl: 32,
  pill: 999,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const type = {
  largeTitle: { fontSize: 32, fontWeight: '700' as const, letterSpacing: -0.6, color: colors.text },
  title: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3, color: colors.text },
  headline: { fontSize: 17, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 15, fontWeight: '400' as const, color: colors.text },
  callout: { fontSize: 14, fontWeight: '400' as const, color: colors.textSecondary },
  caption: { fontSize: 12, fontWeight: '500' as const, color: colors.textTertiary },
};

// Height reserved at the bottom of tab screens for the floating glass tab bar.
export const TAB_BAR_SPACE = 92;
