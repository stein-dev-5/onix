import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius as radii } from '../theme';

interface Props {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  radius?: number;
  padding?: number;
  /** Stronger fill for surfaces that sit on top of other glass. */
  strong?: boolean;
  /** Tint the glass with the accent gradient. */
  tinted?: boolean;
}

/**
 * Liquid-glass surface.
 * iOS: real backdrop blur (system material) + sheen.
 * Android: translucent layered fill + specular sheen + hairline rim, which
 * reads as glass over the orb background without the cost of a live blur.
 */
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
      {Platform.OS === 'ios' ? (
        <BlurView intensity={strong ? 60 : 40} tint="systemUltraThinMaterialDark" style={StyleSheet.absoluteFill} />
      ) : null}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: strong ? colors.glassFillStrong : colors.glassFill },
        ]}
      />
      {tinted ? (
        <LinearGradient
          colors={['rgba(139,124,255,0.28)', 'rgba(79,216,245,0.10)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {/* Specular sheen: bright top-left fading out. */}
      <LinearGradient
        colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0)']}
        locations={[0, 0.45, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[{ padding }, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
    borderTopColor: colors.glassHighlight,
    backgroundColor: Platform.OS === 'android' ? 'rgba(20,20,32,0.35)' : 'transparent',
  },
});
