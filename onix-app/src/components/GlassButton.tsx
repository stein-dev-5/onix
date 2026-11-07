import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, radius } from '../theme';

type Variant = 'primary' | 'glass' | 'danger' | 'success';

interface Props {
  title?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  size?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
}

const FILL: Record<Variant, readonly [string, string, ...string[]]> = {
  primary: colors.accentGradient,
  glass: ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.06)'],
  danger: ['#FF6B7D', '#E0364F'],
  success: ['#4BE3A8', '#1FB57F'],
};

export function GlassButton({
  title,
  icon,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  size = 'lg',
  style,
}: Props) {
  const [scale] = useState(() => new Animated.Value(1));
  const animate = (to: number) =>
    Animated.timing(scale, { toValue: to, duration: 110, useNativeDriver: true }).start();

  const height = size === 'lg' ? 56 : 44;
  const inactive = disabled || loading;

  return (
    <Animated.View style={[{ transform: [{ scale }], opacity: disabled ? 0.45 : 1 }, style]}>
      <Pressable
        disabled={inactive}
        onPressIn={() => animate(0.97)}
        onPressOut={() => animate(1)}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          onPress?.();
        }}
        style={[styles.base, { height, borderRadius: radius.pill }]}
      >
        <LinearGradient colors={FILL[variant]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <LinearGradient
          colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 0.6 }}
          style={[StyleSheet.absoluteFill, { opacity: variant === 'glass' ? 0.5 : 0.6 }]}
        />
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <View style={styles.row}>
            {icon ? <Ionicons name={icon} size={size === 'lg' ? 20 : 18} color="#fff" /> : null}
            {title ? <Text style={[styles.title, size === 'md' && { fontSize: 15 }]}>{title}</Text> : null}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** Round glass icon button (back, call controls, etc). */
export function GlassIconButton({
  icon,
  onPress,
  size = 44,
  active,
  tone = 'glass',
  style,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  size?: number;
  active?: boolean;
  tone?: 'glass' | 'danger' | 'light';
  style?: StyleProp<ViewStyle>;
}) {
  const bg =
    tone === 'danger' ? colors.danger : tone === 'light' || active ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.12)';
  const fg = tone === 'light' || active ? '#111' : '#fff';
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, opacity: pressed ? 0.7 : 1 },
        style,
      ]}
    >
      <Ionicons name={icon} size={size * 0.45} color={fg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: '#fff', fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  iconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: 'rgba(255,255,255,0.2)',
  },
});
