import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GlassButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import { GlassInput } from '../../components/GlassInput';
import { Screen } from '../../components/Screen';
import * as api from '../../services/api';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';

const REASONS: { id: api.ReportReason; title: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'rude', title: 'Грубость или неуважение', icon: 'sad-outline' },
  { id: 'no_help', title: 'Не помогли, разговор не по делу', icon: 'help-circle-outline' },
  { id: 'inappropriate', title: 'Неприемлемое поведение', icon: 'hand-left-outline' },
  { id: 'fraud', title: 'Мошенничество, просьба оплатить вне Onix', icon: 'warning-outline' },
  { id: 'billing', title: 'Неверное списание', icon: 'card-outline' },
  { id: 'technical', title: 'Плохая связь, обрывы', icon: 'wifi-outline' },
  { id: 'other', title: 'Другое', icon: 'ellipsis-horizontal-circle-outline' },
];

/** Complaint about a finished call; lands in the admin queue. */
export default function ReportCall() {
  const { id, peer } = useLocalSearchParams<{ id: string; peer?: string }>();
  const { user } = useAuth();
  const [reason, setReason] = useState<api.ReportReason | null>(null);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  // Clients can complain about the specialist and vice versa; hide client-only reasons for operators.
  const reasons = user?.role === 'operator' ? REASONS.filter((r) => r.id !== 'no_help' && r.id !== 'billing') : REASONS;

  const send = async () => {
    if (!reason) return;
    setSending(true);
    setError('');
    try {
      await api.reportCall(id, reason, comment.trim());
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <Screen back title="Жалоба отправлена" background="warm">
        <GlassCard padding={20}>
          <View style={{ alignItems: 'center', gap: 12 }}>
            <Ionicons name="shield-checkmark" size={44} color={colors.success} />
            <Text style={[type.body, { textAlign: 'center', lineHeight: 22 }]}>
              Служба поддержки рассмотрит обращение и примет решение. Если с вас списали лишнее, деньги вернутся на
              баланс.
            </Text>
          </View>
        </GlassCard>
        <GlassButton title="Готово" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen back title="Сообщить о проблеме" subtitle={peer ? `Звонок с ${peer}` : undefined} background="warm">
      <GlassCard padding={8}>
        {reasons.map((r, i) => {
          const active = r.id === reason;
          return (
            <Pressable
              key={r.id}
              onPress={() => setReason(r.id)}
              style={[styles.row, i > 0 && styles.sep, active && styles.active]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <Ionicons name={r.icon} size={20} color={active ? '#fff' : colors.textSecondary} />
              <Text style={[type.body, { flex: 1 }]}>{r.title}</Text>
              <Ionicons
                name={active ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={active ? colors.accent2 : colors.textTertiary}
              />
            </Pressable>
          );
        })}
      </GlassCard>

      <GlassInput
        label={reason === 'other' ? 'Что случилось? (обязательно)' : 'Подробности (необязательно)'}
        value={comment}
        onChangeText={(t) => setComment(t.slice(0, 2000))}
        placeholder="Опишите ситуацию — это поможет разобраться быстрее"
        multiline
      />
      {error ? <Text style={[type.callout, { color: colors.danger }]}>{error}</Text> : null}
      <GlassButton
        title="Отправить жалобу"
        variant="danger"
        loading={sending}
        disabled={!reason || (reason === 'other' && !comment.trim())}
        onPress={send}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 10, borderRadius: 14 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.08)' },
  active: { backgroundColor: 'rgba(139,124,255,0.18)' },
});
