import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassButton } from '../components/GlassButton';
import { GlassCard } from '../components/GlassCard';
import { GlassInput } from '../components/GlassInput';
import { Screen } from '../components/Screen';
import * as api from '../services/api';
import { useAuth } from '../store/auth';
import { colors, type } from '../theme';
import type { ClientUser } from '../types';
import { formatRub, rubToKopecks } from '../utils/format';
const PRESETS = [300, 500, 1000, 2000, 5000];
export default function TopUp() {
  const { user, refresh } = useAuth();
  const client = user as ClientUser;
  const [amount, setAmount] = useState('1000');
  const [loading, setLoading] = useState(false);
  const value = Number(amount) || 0;
  const pay = async () => {
    setLoading(true);
    try {
      await api.topUp(rubToKopecks(value));
      await refresh();
      router.back();
    } catch (e) {
      Alert.alert('Не удалось пополнить', (e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen
      back
      title="Пополнение"
      subtitle={`Сейчас на балансе ${formatRub(client.balance)}`}
      background="warm"
    >
      <GlassCard tinted strong radius={28} padding={22}>
        <Text style={type.callout}>Сумма</Text>
        <Text style={styles.big} numberOfLines={1} adjustsFontSizeToFit>
          {formatRub(rubToKopecks(value))}
        </Text>
        <View style={styles.presets}>
          {PRESETS.map((p) => {
            const active = value === p;
            return (
              <Pressable
                key={p}
                onPress={() => setAmount(String(p))}
                style={[styles.preset, active && styles.presetActive]}
              >
                <Text style={[styles.presetText, active && { color: '#fffaf6' }]}>
                  {p.toLocaleString('ru-RU')} ₽
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GlassCard>

      <GlassInput
        label="Другая сумма"
        value={amount}
        onChangeText={(t) => setAmount(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        suffix="₽"
      />

      <GlassButton
        title={`Оплатить ${formatRub(rubToKopecks(value))}`}
        icon="card-outline"
        loading={loading}
        onPress={pay}
        disabled={value < 100}
      />
      <Text style={[type.caption, { textAlign: 'center' }]}>
        Минимум 100 ₽. Оплата банковской картой или через СБП.{'\n'}Деньги поступают на баланс сразу.
      </Text>
    </Screen>
  );
}
const styles = StyleSheet.create({
  big: { color: colors.text, fontSize: 48, fontWeight: '800', letterSpacing: -1.2, marginVertical: 6 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  preset: {
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
  },
  presetActive: { backgroundColor: colors.accent },
  presetText: { color: colors.text, fontWeight: '600' },
});
