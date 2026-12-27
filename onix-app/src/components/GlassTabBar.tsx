import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
export type TabIcons = Record<
  string,
  {
    icon: keyof typeof Ionicons.glyphMap;
    iconActive: keyof typeof Ionicons.glyphMap;
  }
>;
export function GlassTabBar({
  state,
  descriptors,
  navigation,
  icons,
}: BottomTabBarProps & {
  icons: TabIcons;
}) {
  const insets = useSafeAreaInsets();
  const routes = state.routes.filter((route) => icons[route.name]);
  const focusedIndex = Math.max(
    0,
    routes.findIndex((route) => state.routes[state.index].key === route.key),
  );
  const [width, setWidth] = useState(0);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const bar = useRef<View>(null);
  const left = useRef(0);
  const dragging = useRef(false);
  const hovered = useRef(focusedIndex);
  const [offset] = useState(() => new Animated.Value(0));
  const itemWidth = Math.max(0, (width - 12) / routes.length);
  const selectedIndex = previewIndex ?? focusedIndex;
  const latest = useRef({ routes, focusedIndex, itemWidth, navigate: (_index: number) => {} });
  const navigate = (index: number) => {
    const route = routes[index];
    if (!route) return;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (index !== focusedIndex && !event.defaultPrevented) {
      void Haptics.selectionAsync().catch(() => {});
      navigation.navigate(route.name, route.params);
    }
  };
  useEffect(() => {
    latest.current = { routes, focusedIndex, itemWidth, navigate };
  });
  useEffect(() => {
    if (!dragging.current)
      Animated.spring(offset, {
        toValue: focusedIndex * itemWidth,
        useNativeDriver: true,
        damping: 24,
        stiffness: 240,
        mass: 0.8,
      }).start();
  }, [focusedIndex, itemWidth, offset]);
  const [pan] = useState(() => {
    const move = (x: number) => {
      const current = latest.current;
      if (!current.itemWidth) return;
      const position = Math.max(
        0,
        Math.min(
          (current.routes.length - 1) * current.itemWidth,
          x - left.current - 6 - current.itemWidth / 2,
        ),
      );
      offset.setValue(position);
      const index = Math.max(
        0,
        Math.min(current.routes.length - 1, Math.floor((x - left.current - 6) / current.itemWidth)),
      );
      if (index !== hovered.current) {
        hovered.current = index;
        setPreviewIndex(index);
        void Haptics.selectionAsync().catch(() => {});
      }
    };
    const finish = (commit: boolean) => {
      dragging.current = false;
      setPreviewIndex(null);
      if (commit) latest.current.navigate(hovered.current);
      requestAnimationFrame(() =>
        Animated.spring(offset, {
          toValue: latest.current.focusedIndex * latest.current.itemWidth,
          useNativeDriver: true,
          damping: 24,
          stiffness: 240,
          mass: 0.8,
        }).start(),
      );
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: (_, g) => {
        dragging.current = true;
        hovered.current = latest.current.focusedIndex;
        offset.stopAnimation();
        bar.current?.measureInWindow((x) => {
          left.current = x;
          move(g.moveX);
        });
      },
      onPanResponderMove: (_, g) => move(g.moveX),
      onPanResponderRelease: () => finish(true),
      onPanResponderTerminate: () => finish(false),
      onPanResponderTerminationRequest: () => false,
    });
  });
  return (
    <View pointerEvents="box-none" style={[styles.dock, { bottom: Math.max(insets.bottom, 10) + 10 }]}>
      <View
        ref={bar}
        {...pan.panHandlers}
        style={styles.bar}
        onLayout={(e) => {
          setWidth(e.nativeEvent.layout.width);
          bar.current?.measureInWindow((x) => {
            left.current = x;
          });
        }}
      >
        {itemWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[styles.pill, { width: itemWidth, transform: [{ translateX: offset }] }]}
          />
        )}
        {routes.map((route, index) => {
          const focused = selectedIndex === index;
          const label = descriptors[route.key].options.title || route.name;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focusedIndex === index }}
              accessibilityLabel={label}
              style={styles.item}
              onPress={() => navigate(index)}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            >
              <Ionicons
                name={focused ? icons[route.name].iconActive : icons[route.name].icon}
                size={22}
                color={focused ? colors.accent : colors.textTertiary}
              />
              <Text style={[styles.label, focused && styles.selectedLabel]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  bar: {
    width: '100%',
    maxWidth: 440,
    flexDirection: 'row',
    padding: 6,
    borderRadius: 30,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    shadowColor: '#26352b',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  pill: {
    position: 'absolute',
    left: 6,
    top: 6,
    bottom: 6,
    borderRadius: 24,
    backgroundColor: colors.sageSoft,
  },
  item: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 3 },
  label: { fontSize: 10, fontWeight: '500', color: colors.textTertiary },
  selectedLabel: { color: colors.accent, fontWeight: '600' },
});
