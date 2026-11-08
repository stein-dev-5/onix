import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassBackground } from '../../components/GlassBackground';
import { GlassButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import { colors, type } from '../../theme';

const FEATURES: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }[] = [
  { icon: 'heart-half-outline', title: 'Психологическая помощь', text: 'Поговорите со специалистом прямо сейчас' },
  { icon: 'videocam-outline', title: 'Аудио и видео', text: 'Защищённые звонки в хорошем качестве' },
  { icon: 'construct-outline', title: 'Мастера по дому', text: 'Сантехник, электрик и другие — по видео' },
];

export default function Welcome() {
  const insets = useSafeAreaInsets();

  // The logo gently floats.
  const float = useSharedValue(0);
  useEffect(() => {
    float.set(withRepeat(withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [float]);
  const floatStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -2 + float.get() * 4 }] }));

  return (
    <View style={[styles.root, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
      <GlassBackground variant="warm" />

      <View style={styles.brand}>
        <Animated.View entering={FadeIn.duration(260)}>
          <Animated.View style={floatStyle}>
            <Image source={require('../../../assets/icon.png')} style={styles.logo} />
          </Animated.View>
        </Animated.View>
        <Animated.Text entering={FadeInDown.delay(60).duration(260)} style={styles.name}>
          Феникс
        </Animated.Text>
        <Animated.Text
          entering={FadeInDown.delay(100).duration(260)}
          style={[type.callout, { textAlign: 'center', fontSize: 16 }]}
        >
          Помощь, когда она нужна.{'\n'}Живые специалисты на связи 24/7.
        </Animated.Text>
      </View>

      <View style={{ gap: 10 }}>
        {FEATURES.map((f, i) => (
          <Animated.View key={f.title} entering={FadeInDown.delay(140 + i * 40).duration(260)}>
            <GlassCard padding={14} radius={20}>
              <View style={styles.feature}>
                <View style={styles.featureIcon}>
                  <Ionicons name={f.icon} size={20} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={type.headline}>{f.title}</Text>
                  <Text style={type.callout}>{f.text}</Text>
                </View>
              </View>
            </GlassCard>
          </Animated.View>
        ))}
      </View>

      <Animated.View entering={FadeInUp.delay(260).duration(260)} style={{ gap: 12 }}>
        <GlassButton title="Создать аккаунт" onPress={() => router.push('/register')} />
        <GlassButton title="У меня уже есть аккаунт" variant="glass" onPress={() => router.push('/login')} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 20, justifyContent: 'space-between' },
  brand: { alignItems: 'center', gap: 12 },
  logo: { width: 96, height: 96, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  name: { color: colors.text, fontSize: 40, fontWeight: '800', letterSpacing: 2 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  featureIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
});
