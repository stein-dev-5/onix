import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '../theme';
import { GlassBackground } from './GlassBackground';
import { PhoenixMark } from './PhoenixMark';

SplashScreen.preventAutoHideAsync().catch(() => {});

const MIN_SHOW_MS = 800;

/** The firebird rises into view, followed by the Феникс wordmark. */
export function AnimatedSplash({ ready }: { ready: boolean }) {
  const [gone, setGone] = useState(false);
  const [minTimePassed, setMinTimePassed] = useState(false);
  const reveal = useSharedValue(0);
  const word = useSharedValue(0);
  const exit = useSharedValue(0);

  useEffect(() => {
    reveal.set(withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) }));
    word.set(withDelay(220, withTiming(1, { duration: 400, easing: Easing.out(Easing.quad) })));
    const timer = setTimeout(() => setMinTimePassed(true), MIN_SHOW_MS);
    return () => clearTimeout(timer);
    // Shared values are stable refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready || !minTimePassed) return;
    exit.set(
      withTiming(1, { duration: 320, easing: Easing.inOut(Easing.cubic) }, (done) => {
        if (done) runOnJS(setGone)(true);
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, minTimePassed]);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: reveal.get(),
    transform: [{ translateY: (1 - reveal.get()) * 14 }, { scale: 0.84 + reveal.get() * 0.16 + exit.get() * 0.12 }],
  }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: word.get() * (1 - exit.get()),
    transform: [{ translateY: (1 - word.get()) * 6 }],
  }));
  const rootStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.get() }));

  if (gone) return null;

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, rootStyle]}
      pointerEvents={ready && minTimePassed ? 'none' : 'auto'}
      onLayout={() => SplashScreen.hideAsync().catch(() => {})}
    >
      <GlassBackground variant="warm" />
      <Animated.View style={logoStyle}>
        <PhoenixMark size={170} />
      </Animated.View>
      <Animated.View style={[styles.wordWrap, wordStyle]}>
        <Text style={styles.word}>Феникс</Text>
        <Text style={styles.tagline}>ПОМОЩЬ РЯДОМ</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, zIndex: 100 },
  wordWrap: { alignItems: 'center', marginTop: 22 },
  word: { color: colors.text, fontSize: 32, fontWeight: '800', letterSpacing: 3 },
  tagline: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 2.4, marginTop: 8 },
});
