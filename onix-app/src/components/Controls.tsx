import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, type } from '../theme';
export function GlassSwitch({
  value,
  onChange,
  disabled,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const [anim] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.timing(anim, { toValue: value ? 1 : 0, duration: 180, useNativeDriver: false }).start();
  }, [value, anim]);
  const W = 64;
  const H = 36;
  const K = 28;
  const left = anim.interpolate({ inputRange: [0, 1], outputRange: [4, W - K - 4] });
  const bg = anim.interpolate({ inputRange: [0, 1], outputRange: [colors.surfaceMuted, colors.success] });
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onChange(!value);
      }}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View style={[styles.track, { width: W, height: H, backgroundColor: bg }]}>
        <Animated.View style={[styles.knob, { width: K, height: K, left }]} />
      </Animated.View>
    </Pressable>
  );
}
export function Chip({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  active?: boolean;
  onPress?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.chip,
        active && styles.chipActive,
        (pressed || hovered) && (active ? styles.chipActivePressed : styles.chipPressed),
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={15} color={active ? colors.bgElevated : colors.textSecondary} />
      ) : null}
      <Text style={[styles.chipText, active && { color: colors.bgElevated }]}>{label}</Text>
    </Pressable>
  );
}
export function ChipRow<T extends string>({
  items,
  value,
  onChange,
}: {
  items: {
    id: T;
    label: string;
    icon?: keyof typeof Ionicons.glyphMap;
  }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
      style={{ marginHorizontal: -16 }}
    >
      {items.map((it) => (
        <Chip
          key={it.id}
          label={it.label}
          icon={it.icon}
          active={it.id === value}
          onPress={() => onChange(it.id)}
        />
      ))}
    </ScrollView>
  );
}
export function Segmented<T extends string>({
  items,
  value,
  onChange,
}: {
  items: {
    id: T;
    label: string;
  }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {items.map((it) => {
        const active = it.id === value;
        return (
          <Pressable
            key={it.id}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onChange(it.id);
            }}
            style={[styles.segmentItem, active && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, active && { color: colors.bgElevated }]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
export function EmptyState({
  icon,
  title,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text?: string;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.textSecondary} />
      </View>
      <Text style={[type.headline, { textAlign: 'center' }]}>{title}</Text>
      {text ? <Text style={[type.callout, { textAlign: 'center' }]}>{text}</Text> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  track: {
    borderRadius: radius.pill,
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
  },
  knob: {
    position: 'absolute',
    borderRadius: radius.pill,
    backgroundColor: '#fff',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
  },
  chipActive: { borderColor: colors.text, backgroundColor: colors.text },
  chipPressed: { backgroundColor: colors.surfaceMuted, borderColor: colors.textTertiary },
  chipActivePressed: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
  segment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.md,
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
  },
  segmentItem: {
    flex: 1,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  segmentActive: { backgroundColor: colors.accent },
  segmentText: { color: colors.textSecondary, fontWeight: '600', fontSize: 14 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 32, paddingHorizontal: 24 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
    marginBottom: 4,
  },
});
