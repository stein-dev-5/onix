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
  glass: [colors.bgElevated, colors.bg],
  danger: [colors.danger, colors.danger],
  success: [colors.success, colors.success],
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
        accessibilityRole="button"
        accessibilityLabel={title}
        disabled={inactive}
        onPressIn={() => animate(0.97)}
        onPressOut={() => animate(1)}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          onPress?.();
        }}
        style={[styles.base, { height, borderRadius: radius.md }]}
      >
        <LinearGradient
          colors={FILL[variant]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {loading ? (
          <ActivityIndicator color={variant === 'glass' ? colors.text : '#fff'} />
        ) : (
          <View style={styles.row}>
            {icon ? (
              <Ionicons
                name={icon}
                size={size === 'lg' ? 20 : 18}
                color={variant === 'glass' ? colors.text : '#fff'}
              />
            ) : null}
            {title ? (
              <Text
                style={[
                  styles.title,
                  variant === 'glass' && { color: colors.text },
                  size === 'md' && { fontSize: 15 },
                ]}
              >
                {title}
              </Text>
            ) : null}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}
export function GlassIconButton({
  icon,
  onPress,
  size = 44,
  active,
  accessibilityLabel,
  tone = 'glass',
  style,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  size?: number;
  active?: boolean;
  accessibilityLabel?: string;
  tone?: 'glass' | 'danger' | 'light' | 'call';
  style?: StyleProp<ViewStyle>;
}) {
  const bg =
    tone === 'danger'
      ? colors.danger
      : tone === 'call' && !active
        ? '#ffffff12'
        : tone === 'light' || active
          ? colors.accent
          : colors.bgElevated;
  const fg = tone === 'danger' || tone === 'light' || tone === 'call' || active ? '#f3f4eb' : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || icon}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.iconBtn,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          opacity: pressed ? 0.7 : 1,
        },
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
    borderColor: colors.glassBorder,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: '#fff', fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  iconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
  },
});
