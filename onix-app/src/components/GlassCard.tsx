import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius as radii } from '../theme';

interface Props {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  radius?: number;
  padding?: number;
  /** Opaque elevated surface for primary content. */
  strong?: boolean;
  /** Soft terracotta-to-sage brand gradient. */
  tinted?: boolean;
}

/** Warm elevated card; the legacy component name is kept to avoid broad renames. */
export function GlassCard({
  children,
  style,
  contentStyle,
  radius = radii.lg,
  padding = 16,
  strong,
  tinted,
}: Props) {
  return (
    <View style={[styles.base, { borderRadius: radius }, style]}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: strong ? colors.glassFillStrong : colors.glassFill },
        ]}
      />
      {tinted ? (
        <LinearGradient
          colors={[colors.accentSoft, colors.sageSoft]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <LinearGradient
        colors={['rgba(255,255,255,0.32)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[{ padding }, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderTopColor: colors.glassHighlight,
    backgroundColor: colors.bgElevated,
    elevation: 2,
    shadowColor: '#4b2b20',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
  },
});
