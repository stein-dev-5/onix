import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import * as api from '../services/api';
import { colors, type } from '../theme';
import { GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';
import { GlassInput } from './GlassInput';

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={i <= Math.round(value) ? 'star' : 'star-outline'} size={size} color={colors.warning} />
      ))}
    </View>
  );
}

/** Post-call rating card for the client. */
export function RateCall({ callId, peer }: { callId: string; peer: string }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');

  if (state === 'done') {
    return (
      <GlassCard padding={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="heart" size={20} color={colors.accent} />
          <Text style={type.body}>Спасибо за отзыв!</Text>
        </View>
      </GlassCard>
    );
  }

  const send = async () => {
    setState('sending');
    try {
      await api.reviewCall(callId, rating, comment);
      setState('done');
    } catch (e) {
      setError((e as Error).message);
      setState('error');
    }
  };

  return (
    <GlassCard padding={16}>
      <Text style={[type.headline, { textAlign: 'center' }]}>Как прошёл разговор с {peer}?</Text>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Pressable
            key={i}
            hitSlop={6}
            accessibilityLabel={`${i} из 5`}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setRating(i);
            }}
          >
            <Ionicons name={i <= rating ? 'star' : 'star-outline'} size={36} color={colors.warning} />
          </Pressable>
        ))}
      </View>
      {rating > 0 ? (
        <View style={{ gap: 10 }}>
          <GlassInput
            value={comment}
            onChangeText={(t) => setComment(t.slice(0, 1000))}
            placeholder="Комментарий (необязательно)"
            multiline
          />
          {state === 'error' ? <Text style={[type.caption, { color: colors.danger }]}>{error}</Text> : null}
          <GlassButton title="Отправить отзыв" size="md" loading={state === 'sending'} onPress={send} />
        </View>
      ) : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 12 },
});
