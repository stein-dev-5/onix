import { router } from 'expo-router';
import { Children, type ReactNode } from 'react';
import {
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing, TAB_BAR_SPACE, type } from '../theme';
import { GlassBackground } from './GlassBackground';
import { GlassIconButton } from './GlassButton';

interface Props {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  /** Show a glass back button. */
  back?: boolean;
  right?: ReactNode;
  scroll?: boolean;
  /** Screen lives inside the tab navigator — leave room for the floating bar. */
  tabs?: boolean;
  background?: 'default' | 'warm' | 'call';
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({
  children,
  title,
  subtitle,
  back,
  right,
  scroll = true,
  tabs,
  background = 'default',
  refreshing,
  onRefresh,
  contentStyle,
}: Props) {
  const insets = useSafeAreaInsets();

  const header =
    title || back || right ? (
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 8 }}>
          {back ? <GlassIconButton icon="chevron-back" onPress={() => router.back()} /> : null}
          {title ? <Text style={[type.editorial,{fontSize:32,lineHeight:38}]}>{title}</Text> : null}
          {subtitle ? <Text style={type.callout}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
    ) : null;

  const padding = {
    paddingTop: insets.top + spacing.md,
    paddingBottom: (tabs ? TAB_BAR_SPACE : spacing.xxl) + insets.bottom,
  };

  return (
    <View style={styles.root}>
      <GlassBackground variant={background} />
      {scroll ? (
          // Keeps the focused input above the keyboard (Android edge-to-edge included).
          <KeyboardAwareScrollView
            bottomOffset={28}
            contentContainerStyle={[styles.content, padding, contentStyle]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={!!refreshing}
                  onRefresh={onRefresh}
                  tintColor={colors.accent}
                  colors={[colors.accent]}
                  progressBackgroundColor={colors.bgElevated}
                />
              ) : undefined
            }
          >
            <Staggered>
              {header}
              {children}
            </Staggered>
          </KeyboardAwareScrollView>
        ) : (
          <KeyboardAvoidingView behavior="padding" style={[styles.content, padding, { flex: 1 }, contentStyle]}>
            <Staggered>
              {header}
              {children}
            </Staggered>
          </KeyboardAvoidingView>
        )}
    </View>
  );
}

/** Blocks of a screen slide up one after another when it opens. */
function Staggered({ children }: { children: ReactNode }) {
  return Children.toArray(children).map((child, i) => (
    <Animated.View key={(child as { key?: string }).key ?? i} entering={FadeInDown.delay(Math.min(i, 5) * 30).duration(220)}>
      {child}
    </Animated.View>
  ));
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={type.headline}>{children}</Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 22, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md, marginBottom: 8 },
  section: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
    marginHorizontal: 4,
  },
});
