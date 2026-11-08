// Феникс: sunlit paper, flame terracotta and calm sage.

export const colors = {
  bg: '#f6f0e7',
  bgElevated: '#fffcf7',
  surfaceMuted: '#eee5da',

  text: '#34251f',
  textSecondary: '#806a5e',
  textTertiary: '#a18d81',

  glassFill: 'rgba(255,252,247,0.94)',
  glassFillStrong: '#fffcf7',
  glassBorder: 'rgba(76,49,38,0.11)',
  glassHighlight: 'rgba(255,255,255,0.92)',

  accent: '#c45f3b',
  accent2: '#66836b',
  accentSoft: '#f4dccb',
  sageSoft: '#e3ece2',
  accentGradient: ['#e59a62', '#c45f3b', '#9f432d'] as const,

  success: '#347856',
  danger: '#bd4743',
  warning: '#a87513',

  orbViolet: '#e9dfe8',
  orbCyan: '#dfebdd',
  orbPink: '#f3d3bc',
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
