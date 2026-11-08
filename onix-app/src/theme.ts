// Феникс: warm paper, terracotta, sage and lilac — the same palette as the site.

export const colors = {
  bg: '#f3eee6',
  bgElevated: '#fbf7f1',

  text: '#3a2b24',
  textSecondary: '#8a7166',
  textTertiary: 'rgba(138,113,102,0.72)',

  glassFill: 'rgba(251,247,241,0.82)',
  glassFillStrong: 'rgba(255,252,248,0.94)',
  glassBorder: 'rgba(58,43,36,0.12)',
  glassHighlight: 'rgba(255,255,255,0.85)',

  accent: '#c4623e',
  accent2: '#6f8f72',
  accentGradient: ['#e38a62', '#c4623e', '#a34e30'] as const,

  success: '#3d8f62',
  danger: '#c44848',
  warning: '#b8860b',

  orbViolet: '#e7e1f4',
  orbCyan: '#e3efe2',
  orbPink: '#f6ddcf',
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
