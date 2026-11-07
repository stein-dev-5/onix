import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';

const PALETTES: [string, string][] = [
  ['#9A7BFF', '#4FD8F5'],
  ['#E0469B', '#9A7BFF'],
  ['#1FB6E0', '#34D399'],
  ['#FFC857', '#E0469B'],
  ['#5B8CFF', '#9A7BFF'],
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

function paletteFor(seed: string): [string, string] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTES[h % PALETTES.length];
}

export function Avatar({
  name,
  uri,
  size = 56,
  online,
}: {
  name: string;
  uri?: string;
  size?: number;
  online?: boolean;
}) {
  const dot = Math.max(12, size * 0.24);
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]}>
        {uri ? (
          <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
        ) : (
          <LinearGradient
            colors={paletteFor(name)}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, styles.center]}
          >
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.36 }}>{initials(name) || '•'}</Text>
          </LinearGradient>
        )}
      </View>
      {online !== undefined ? (
        <View
          style={[
            styles.dot,
            {
              width: dot,
              height: dot,
              borderRadius: dot / 2,
              backgroundColor: online ? colors.success : '#6B6B7B',
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: colors.bgElevated,
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: 0, bottom: 0, borderWidth: 2.5, borderColor: colors.bg },
});
