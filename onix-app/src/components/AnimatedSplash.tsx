import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { colors } from '../theme';
import { GlassBackground } from './GlassBackground';

// Keep the native splash (same ring on the same onyx color) until we take over.
SplashScreen.preventAutoHideAsync().catch(() => {});

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = 150;
const R = 52;
const STROKE = 22;
const CIRC = 2 * Math.PI * R;
const MIN_SHOW_MS = 800;

/**
 * Branded intro: the glass ring draws itself, pulses, the wordmark fades in;
 * when the app is ready the whole thing zooms and dissolves into the first screen.
 */
export function AnimatedSplash({ ready }: { ready: boolean }) {
  const [gone, setGone] = useState(false);
  const [minTimePassed, setMinTimePassed] = useState(false);

  const draw = useSharedValue(0); // 0 → 1: ring stroke drawn
  const scale = useSharedValue(0.94);
  const glow = useSharedValue(0);
  const word = useSharedValue(0);
  const exit = useSharedValue(0);

  useEffect(() => {
    draw.set(withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) }));
    scale.set(withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
    glow.set(withDelay(250, withTiming(0.8, { duration: 500 })));
    word.set(withDelay(250, withTiming(1, { duration: 400, easing: Easing.out(Easing.quad) })));
    const t = setTimeout(() => setMinTimePassed(true), MIN_SHOW_MS);
    return () => clearTimeout(t);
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

  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: CIRC * (1 - draw.get()) }));
  const glowProps = useAnimatedProps(() => ({ opacity: 0.25 + glow.get() * 0.5 }));
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() * (1 + exit.get() * 0.15) }],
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
      <GlassBackground />
      <Animated.View style={logoStyle}>
        <Svg width={SIZE} height={SIZE} viewBox="0 0 150 150">
          <Defs>
            <LinearGradient id="splashRing" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#C9B8FF" />
              <Stop offset="0.35" stopColor="#8F74FF" />
              <Stop offset="0.7" stopColor="#5B8CFF" />
              <Stop offset="1" stopColor="#4FE3F5" />
            </LinearGradient>
          </Defs>
          {/* soft glow behind the ring */}
          <AnimatedCircle cx={75} cy={75} r={R} stroke="url(#splashRing)" strokeWidth={STROKE + 18} fill="none" animatedProps={glowProps} strokeOpacity={0.35} />
          <AnimatedCircle
            cx={75}
            cy={75}
            r={R}
            stroke="url(#splashRing)"
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${CIRC} ${CIRC}`}
            animatedProps={ringProps}
            transform="rotate(-90 75 75)"
          />
          <Circle cx={75} cy={75} r={R + STROKE / 2 - 1} stroke="#fff" strokeOpacity={0.3} strokeWidth={1.5} fill="none" />
          <Circle cx={75 + R * 0.72} cy={75 - R * 0.72} r={4.5} fill="#fff" />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.wordWrap, wordStyle]}>
        <Text style={styles.word}>ONIX</Text>
        <Text style={styles.tagline}>помощь рядом</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, zIndex: 100 },
  wordWrap: { alignItems: 'center', marginTop: 18 },
  word: { color: '#fff', fontSize: 30, fontWeight: '800', letterSpacing: 10, marginLeft: 10 },
  tagline: { color: colors.textSecondary, fontSize: 13, letterSpacing: 2, marginTop: 4 },
});
