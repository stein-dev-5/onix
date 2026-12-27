import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../theme';
export const GlassBackground = memo(function GlassBackground({
  variant = 'default',
}: {
  variant?: 'default' | 'warm' | 'call';
}) {
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: variant === 'call' ? colors.callBg : colors.bg }]}
    />
  );
});
