import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius } from '../theme';

export type TabIcons = Record<string, { icon: keyof typeof Ionicons.glyphMap; iconActive: keyof typeof Ionicons.glyphMap }>;

const PAD = 5;
const SPRING = { damping: 30, stiffness: 320, mass: 0.8, overshootClamping: true };

/**
 * Floating liquid-glass tab bar (iOS 26 style): a glass lens slides under the
 * active tab, and you can press anywhere on the bar and drag the lens across
 * tabs — it follows the finger, ticks with haptics and switches on release.
 */
export function GlassTabBar({ state, descriptors, navigation, icons }: BottomTabBarProps & { icons: TabIcons }) {
  const insets = useSafeAreaInsets();
  const routes = state.routes.filter((r) => icons[r.name]);
  const count = routes.length;

  const [barWidth, setBarWidth] = useState(0);
  const itemW = barWidth > 0 ? (barWidth - PAD * 2) / count : 0;

  // Position of the lens in "tab units" (0 … count-1), fractional while dragging.
  const pos = useSharedValue(state.index);
  const dragging = useSharedValue(0);
  const lastTick = useSharedValue(state.index);
  const current = useSharedValue(state.index);

  useEffect(() => {
    pos.set(withSpring(state.index, SPRING));
    lastTick.set(state.index);
    current.set(state.index);
  }, [state.index, pos, lastTick, current]);

  const go = (index: number) => {
    const route = routes[index];
    if (!route) return;
    const focused = state.routes[state.index]?.key === route.key;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
  };
  const tick = () => Haptics.selectionAsync().catch(() => {});
  // A drag ends with a finger-up over a tab; that must not also count as a tap on it.
  const justDragged = useSharedValue(0);

  const toUnits = (x: number) => {
    'worklet';
    return Math.min(count - 1, Math.max(0, (x - PAD) / itemW - 0.5));
  };

  const pan = Gesture.Pan()
    .enabled(itemW > 0)
    .activeOffsetX([-8, 8])
    .onBegin((e) => {
      justDragged.set(0);
      dragging.set(withSpring(1, SPRING));
      pos.set(withSpring(toUnits(e.x), SPRING));
    })
    .onUpdate((e) => {
      const u = toUnits(e.x);
      pos.set(u);
      const nearest = Math.round(u);
      if (nearest !== lastTick.get()) {
        lastTick.set(nearest);
        runOnJS(tick)();
      }
    })
    .onEnd((e) => {
      const target = Math.round(toUnits(e.x));
      pos.set(withSpring(target, SPRING));
      justDragged.set(1);
      runOnJS(go)(target);
    })
    .onFinalize((_e, success) => {
      dragging.set(withSpring(0, SPRING));
      // A plain tap: the lens peeked at the finger; settle it back (a tap on another tab moves it on).
      if (!success) pos.set(withSpring(current.get(), SPRING));
    });

  const lensStyle = useAnimatedStyle(() => ({
    width: itemW,
    transform: [
      { translateX: PAD + pos.get() * itemW },
      // The lens swells a little while held, like a drop of glass under the finger.
      { scaleX: 1 + dragging.get() * 0.05 },
      { scaleY: 1 + dragging.get() * 0.08 },
    ],
    opacity: itemW > 0 ? 1 : 0,
  }));

  return (
    <View style={[styles.wrap, { bottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <GestureDetector gesture={pan}>
        <View style={styles.bar} onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}>
          {Platform.OS === 'ios' ? (
            <BlurView intensity={70} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(22,22,34,0.9)' }]} />
          )}
          <View style={[StyleSheet.absoluteFill, styles.sheen]} />
          <Animated.View style={[styles.lens, lensStyle]} pointerEvents="none" />

          {routes.map((route, index) => {
            const options = descriptors[route.key].options;
            const label = typeof options.title === 'string' ? options.title : route.name;
            const focused = state.routes[state.index]?.key === route.key;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                onPress={() => {
                  if (justDragged.get()) {
                    justDragged.set(0);
                    return;
                  }
                  if (!focused) tick();
                  go(index);
                }}
                style={styles.item}
              >
                <TabItem index={index} pos={pos} cfg={icons[route.name]} label={label} focused={focused} />
              </Pressable>
            );
          })}
        </View>
      </GestureDetector>
    </View>
  );
}

function TabItem({
  index,
  pos,
  cfg,
  label,
  focused,
}: {
  index: number;
  pos: SharedValue<number>;
  cfg: TabIcons[string];
  label: string;
  focused: boolean;
}) {
  // Icons react to the lens continuously: the closer it is, the bigger and brighter.
  const iconStyle = useAnimatedStyle(() => {
    const d = Math.min(1, Math.abs(pos.get() - index));
    return { transform: [{ scale: interpolate(d, [0, 1], [1.04, 0.97]) }, { translateY: interpolate(d, [0, 1], [-1, 0]) }] };
  });
  const labelStyle = useAnimatedStyle(() => {
    const d = Math.min(1, Math.abs(pos.get() - index));
    return { color: interpolateColor(d, [0, 1], ['#ffffff', colors.textSecondary]) };
  });
  return (
    <View style={styles.pill}>
      <Animated.View style={iconStyle}>
        <Ionicons name={focused ? cfg.iconActive : cfg.icon} size={20} color={focused ? '#fff' : colors.textSecondary} />
      </Animated.View>
      <Animated.Text style={[styles.label, labelStyle]} numberOfLines={1}>
        {label}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 460,
    padding: PAD,
    borderRadius: radius.pill,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
    borderTopColor: colors.glassHighlight,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  sheen: { backgroundColor: 'rgba(255,255,255,0.04)' },
  lens: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: 0,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  item: { flex: 1 },
  pill: { alignItems: 'center', justifyContent: 'center', paddingVertical: 5, gap: 1 },
  label: { fontSize: 10, fontWeight: '600', color: colors.textSecondary },
});
